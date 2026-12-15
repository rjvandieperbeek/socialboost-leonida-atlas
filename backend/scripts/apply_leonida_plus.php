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
 $present=[];foreach($required as $table){$q=$pdo->prepare('SHOW TABLES LIKE ?');$q->execute([$table]);$present[$table]=(bool)$q->fetchColumn();}
 $q=$pdo->query("SHOW COLUMNS FROM users LIKE 'tier'");$tierPresent=(bool)$q->fetch();
 if($tierPresent&&count(array_filter($present))===count($required)){echo "Leonida+ migration already applied and verified.\n";exit(0);}
 if($tierPresent||count(array_filter($present))>0)throw new RuntimeException('Partial migration detected; inspect the database and restore from backup before retrying.');
 $backupDir=$home.'/private/playerhub/backups';if(!is_dir($backupDir)&&!mkdir($backupDir,0700,true))throw new RuntimeException('Unable to create private backup directory.');
 $backup=$backupDir.'/sb_playerhub_test-before-leonida-plus-'.gmdate('Ymd-His').'.sql';
 $defaults=$home.'/private/playerhub/.mysqldump-'.bin2hex(random_bytes(6)).'.cnf';
 $contents="[client]\nhost=".(string)$db['host']."\nport=".(int)$db['port']."\nuser=".(string)$db['username']."\npassword=".(string)$db['password']."\n";
 if(file_put_contents($defaults,$contents,LOCK_EX)===false)throw new RuntimeException('Unable to write temporary dump credentials.');
 chmod($defaults,0600);
 try{
  $cmd='mysqldump --defaults-extra-file='.escapeshellarg($defaults).' --single-transaction --routines --triggers --databases sb_playerhub_test > '.escapeshellarg($backup).' 2>/dev/null';
  exec($cmd,$output,$code);
  if($code!==0||!is_file($backup)||filesize($backup)<1024)throw new RuntimeException('Full staging database backup failed.');
 }finally{if(is_file($defaults))unlink($defaults);}
 $sql=file_get_contents($migrationPath);if(!is_string($sql)||trim($sql)==='')throw new RuntimeException('Migration file is empty.');
 $sql=preg_replace('~^--.*$~m','',$sql);
 foreach(explode(';',$sql) as $statement){$statement=trim($statement);if($statement!=='')$pdo->exec($statement);}
 foreach($required as $table){$pdo->query('SELECT * FROM '.$table.' LIMIT 0');}
 $q=$pdo->query("SHOW COLUMNS FROM users LIKE 'tier'");if(!$q->fetch())throw new RuntimeException('The users.tier field is missing after migration.');
 echo "Leonida+ migration applied and verified on sb_playerhub_test. Full backup: ".$backup."\n";
}catch(Throwable $e){error_log('Leonida+ migration failed: '.get_class($e));fwrite(STDERR,"Leonida+ migration failed. A database backup is retained if it completed; inspect before retrying.\n");exit(4);}
