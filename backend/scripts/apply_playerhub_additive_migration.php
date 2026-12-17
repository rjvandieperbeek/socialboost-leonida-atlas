<?php
declare(strict_types=1);

/*
 * Safely applies only the new additive community/Elite schema to sb_playerhub_test.
 * Creates a private full PDO database backup before the first schema change.
 * Usage: php apply_playerhub_additive_migration.php /path/to/008_community_discussions.sql
 */
$home=rtrim((string)getenv('HOME'),'/');
$configPath=$home.'/private/playerhub/config.php';
$migrationPath=$argv[1]??'';
$allowed=[
 '008_community_discussions.sql'=>[
  'player_community_posts'=>['id','owner_user_id','category','title','body','status','created_at'],
  'player_community_comments'=>['id','post_id','owner_user_id','body','status','created_at'],
  'player_community_reactions'=>['post_id','user_id','reaction_type','created_at'],
  'player_community_post_reports'=>['id','reporter_user_id','post_id','comment_id','reason','status','created_at'],
 ],
 '009_leonida_elite.sql'=>[
  'player_elite_unlocks'=>['user_id','criteria_version','unlocked_at','total_xp_at_unlock','completed_missions_at_unlock','activity_categories_at_unlock'],
 ],
];
if($home===''||!is_file($configPath)||!is_file($migrationPath)){
 fwrite(STDERR,"Additive Player Hub migration blocked: private config or SQL file missing.\n");exit(2);
}
$realMigration=realpath($migrationPath);
$migrationName=basename($migrationPath);
$privateMigrations=realpath($home.'/private/playerhub/migrations');
if(!isset($allowed[$migrationName])||!$realMigration||!$privateMigrations||!str_starts_with($realMigration,$privateMigrations.DIRECTORY_SEPARATOR)){
 fwrite(STDERR,"Additive Player Hub migration blocked: migration is not allowlisted or outside the private migration directory.\n");exit(3);
}
$config=require $configPath;$db=is_array($config)?($config['db']??[]):[];
if(($db['database']??'')!=='sb_playerhub_test'){
 fwrite(STDERR,"Additive Player Hub migration blocked: database scope is not sb_playerhub_test.\n");exit(4);
}
try{
 $pdo=new PDO('mysql:host='.$db['host'].';port='.$db['port'].';dbname='.$db['database'].';charset=utf8mb4',$db['username'],$db['password'],[
  PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC
 ]);
 $expected=$allowed[$migrationName];$present=[];
 foreach(array_keys($expected) as $table){$q=$pdo->query('SHOW TABLES LIKE '.$pdo->quote($table));$present[$table]=(bool)$q->fetchColumn();}
 $presentCount=count(array_filter($present));
 if($presentCount===count($expected)){
  foreach($expected as $table=>$columns){
   $found=array_column($pdo->query('SHOW COLUMNS FROM `'.$table.'`')->fetchAll(PDO::FETCH_ASSOC),'Field');
   foreach($columns as $column)if(!in_array($column,$found,true))throw new RuntimeException('Existing table schema is incomplete: '.$table.'.'.$column);
  }
  echo $migrationName." already applied and schema verified on sb_playerhub_test.\n";exit(0);
 }
 if($presentCount>0)throw new RuntimeException('Partial migration detected; stop and inspect before retrying.');

 $backupDir=$home.'/private/playerhub/backups';
 if(!is_dir($backupDir)&&!mkdir($backupDir,0700,true))throw new RuntimeException('Unable to create private backup directory.');
 $backup=$backupDir.'/sb_playerhub_test-before-'.$migrationName.'-'.gmdate('Ymd-His').'-'.bin2hex(random_bytes(3)).'.sql';
 $handle=fopen($backup,'xb');if(!$handle)throw new RuntimeException('Unable to create private database backup.');
 chmod($backup,0600);
 $write=static function(string $chunk)use($handle):void{if(fwrite($handle,$chunk)===false)throw new RuntimeException('Database backup write failed.');};
 try{
  $write("SET NAMES utf8mb4;\nSET time_zone = '+00:00';\nSET FOREIGN_KEY_CHECKS=0;\n");
  $tables=$pdo->query("SHOW FULL TABLES WHERE Table_type='BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
  foreach($tables as $tableRow){
   $table=(string)$tableRow[0];$quote=static fn(string $name):string=>chr(96).str_replace(chr(96),chr(96).chr(96),$name).chr(96);$quoted=$quote($table);
   $create=$pdo->query('SHOW CREATE TABLE '.$quoted)->fetch(PDO::FETCH_NUM);
   if(!isset($create[1]))throw new RuntimeException('Unable to read a table definition for backup.');
   $write("\nDROP TABLE IF EXISTS ".$quoted.";\n".$create[1].";\n");
   $columns=$pdo->query('SHOW COLUMNS FROM '.$quoted)->fetchAll(PDO::FETCH_ASSOC);
   $columns=array_values(array_filter($columns,static fn($column)=>stripos((string)$column['Extra'],'GENERATED')===false));
   $names=array_map(static fn($column)=>$quote((string)$column['Field']),$columns);
   foreach($pdo->query('SELECT * FROM '.$quoted)->fetchAll(PDO::FETCH_ASSOC) as $row){
    $values=[];
    foreach($columns as $column){
     $name=(string)$column['Field'];$value=$row[$name]??null;
     if($value===null){$values[]='NULL';continue;}
     $type=strtolower((string)$column['Type']);
     $values[]=preg_match('/^(binary|varbinary|tinyblob|blob|mediumblob|longblob|bit)/',$type)?'0x'.bin2hex((string)$value):$pdo->quote((string)$value);
    }
    $write('INSERT INTO '.$quoted.' ('.implode(',',$names).') VALUES ('.implode(',',$values).");\n");
   }
  }
  $write("\nSET FOREIGN_KEY_CHECKS=1;\n");fclose($handle);
 }catch(Throwable $error){if(is_resource($handle))fclose($handle);throw $error;}
 if(!is_file($backup)||filesize($backup)<1024)throw new RuntimeException('Full database backup did not pass its size check.');

 $sql=file_get_contents($realMigration);if(!is_string($sql)||trim($sql)==='')throw new RuntimeException('Migration file is empty.');
 $sql=preg_replace('~^--.*$~m','',$sql);
 foreach(explode(';',$sql) as $statement){$statement=trim($statement);if($statement!=='')$pdo->exec($statement);}
 foreach($expected as $table=>$columns){
  $found=array_column($pdo->query('SHOW COLUMNS FROM `'.$table.'`')->fetchAll(PDO::FETCH_ASSOC),'Field');
  foreach($columns as $column)if(!in_array($column,$found,true))throw new RuntimeException('Post-migration schema verification failed: '.$table.'.'.$column);
 }
 echo $migrationName." applied and verified on sb_playerhub_test. Full private backup: ".$backup."\n";
}catch(Throwable $error){
 error_log('Additive Player Hub migration failed: '.get_class($error).' '.$error->getCode().' '.$error->getMessage());
 fwrite(STDERR,"Additive Player Hub migration failed. A full backup is retained if it completed; inspect before retrying.\n");exit(5);
}
