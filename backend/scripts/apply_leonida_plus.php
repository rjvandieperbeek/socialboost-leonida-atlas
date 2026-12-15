<?php
declare(strict_types=1);

/*
 * Creates a private full database dump before applying migration 006.
 * Usage: php apply_leonida_plus.php /path/to/006_leonida_plus.sql
 * Never points outside the isolated sb_playerhub_test database.
 */
$home=rtrim((string)getenv('HOME'),'/');
$configPath=$home.'/private/playerhub/config.php';
$migrationPath=$argv[1]??'';
if($home===''||!is_file($configPath)||!is_file($migrationPath)){fwrite(STDERR,"Leonida+ migration blocked: private config or migration is missing.\n");exit(2);}
$config=require $configPath;$db=is_array($config)?($config['db']??[]):[];
if(($db['database']??'')!=='sb_playerhub_test'){fwrite(STDERR,"Leonida+ migration blocked: database scope is not sb_playerhub_test.\n");exit(3);}
try{
 $pdo=new PDO('mysql:host='.$db['host'].';port='.$db['port'].';dbname='.$db['database'].';charset=utf8mb4',$db['username'],$db['password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
 $required=['leonida_plus_waitlist','leonida_plus_votes','leonida_plus_poll','leonida_plus_events','leonida_plus_rate_limits','leonida_plus_analytics_consents'];
 $present=[];foreach($required as $table){$q=$pdo->query('SHOW TABLES LIKE '.$pdo->quote($table));$present[$table]=(bool)$q->fetchColumn();}
 $q=$pdo->query("SHOW COLUMNS FROM users LIKE 'tier'");$tierPresent=(bool)$q->fetch();
 $presentCount=count(array_filter($present));
 if($presentCount===count($required)&&!$tierPresent){echo "Leonida+ migration already applied and verified; existing account schema is unchanged.\n";exit(0);}
 if($presentCount>0&&$presentCount<count($required))throw new RuntimeException('Partial migration detected; inspect the database and restore from backup before retrying.');
 $backupDir=$home.'/private/playerhub/backups';if(!is_dir($backupDir)&&!mkdir($backupDir,0700,true))throw new RuntimeException('Unable to create private backup directory.');
 $backup=$backupDir.'/sb_playerhub_test-before-leonida-plus-'.gmdate('Ymd-His').'-'.bin2hex(random_bytes(3)).'.sql';
 $handle=fopen($backup,'xb');if(!$handle)throw new RuntimeException('Unable to create private database backup.');
 chmod($backup,0600);
 $write=static function(string $chunk) use($handle):void { if(fwrite($handle,$chunk)===false)throw new RuntimeException('Database backup write failed.'); };
 try {
  $write("-- Full PDO backup of isolated sb_playerhub_test before Leonida+ migration.\nSET NAMES utf8mb4;\nSET time_zone = '+00:00';\nSET FOREIGN_KEY_CHECKS=0;\n");
  $tables=$pdo->query("SHOW FULL TABLES WHERE Table_type='BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
  foreach($tables as $tableRow){
   $table=(string)$tableRow[0];$quoteIdentifier=static fn(string $name):string=>chr(96).str_replace(chr(96),chr(96).chr(96),$name).chr(96);$quoted=$quoteIdentifier($table);
   $create=$pdo->query('SHOW CREATE TABLE '.$quoted)->fetch(PDO::FETCH_NUM);
   if(!isset($create[1]))throw new RuntimeException('Unable to read a table definition for backup.');
   $write("\nDROP TABLE IF EXISTS ".$quoted.";\n".$create[1].";\n");
   $columns=$pdo->query('SHOW COLUMNS FROM '.$quoted)->fetchAll(PDO::FETCH_ASSOC);
   $columns=array_values(array_filter($columns,static fn($column)=>stripos((string)$column['Extra'],'GENERATED')===false));
   $names=array_map(static fn($column)=>$quoteIdentifier((string)$column['Field']),$columns);
   $rows=$pdo->query('SELECT * FROM '.$quoted);
   while($row=$rows->fetch(PDO::FETCH_ASSOC)){
    $values=[];
    foreach($columns as $column){
     $name=(string)$column['Field'];$value=$row[$name]??null;
     if($value===null){$values[]='NULL';continue;}
     $type=strtolower((string)$column['Type']);
     if(preg_match('/^(binary|varbinary|tinyblob|blob|mediumblob|longblob|bit)/',$type))$values[]='0x'.bin2hex((string)$value);
     else $values[]=$pdo->quote((string)$value);
    }
    $write('INSERT INTO '.$quoted.' ('.implode(',',$names).') VALUES ('.implode(',',$values).");\n");
   }
  }
  $write("\nSET FOREIGN_KEY_CHECKS=1;\n");
  fclose($handle);
 } catch(Throwable $e){if(is_resource($handle))fclose($handle);throw $e;}
 if(!is_file($backup)||filesize($backup)<1024)throw new RuntimeException('Full staging database backup did not pass its size check.');
 if($tierPresent){
  // The earlier research-only draft added an unused users.tier column. Remove it only
  // after the full private backup above; no entitlement code reads or writes this field.
  $pdo->exec('ALTER TABLE users DROP COLUMN tier');
 }
 if($presentCount===count($required)){
  foreach($required as $table){$pdo->query('SELECT * FROM '.$table.' LIMIT 0');}
  echo "Leonida+ tables verified; unused users.tier removed after backup. Full backup: ".$backup."\n";
  exit(0);
 }
 $sql=file_get_contents($migrationPath);if(!is_string($sql)||trim($sql)==='')throw new RuntimeException('Migration file is empty.');
 $sql=preg_replace('~^--.*$~m','',$sql);
 foreach(explode(';',$sql) as $statement){$statement=trim($statement);if($statement!=='')$pdo->exec($statement);}
 foreach($required as $table){$pdo->query('SELECT * FROM '.$table.' LIMIT 0');}
 $q=$pdo->query("SHOW COLUMNS FROM users LIKE 'tier'");if($q->fetch())throw new RuntimeException('Unexpected users.tier field remains after Leonida+ migration.');
 echo "Leonida+ migration applied and verified on sb_playerhub_test without changing the existing account schema. Full backup: ".$backup."\n";
}catch(Throwable $e){error_log('Leonida+ migration failed: '.get_class($e).' '.$e->getCode().' '.$e->getMessage());fwrite(STDERR,"Leonida+ migration failed. A database backup is retained if it completed; inspect before retrying.\n");exit(4);}
