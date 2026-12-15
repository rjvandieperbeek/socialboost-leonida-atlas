<?php
declare(strict_types=1);
/** Back up the entire isolated staging DB before applying migration 007. */
$home=rtrim((string)getenv('HOME'),'/');$configPath=$home.'/private/playerhub/config.php';$migration=$argv[1]??'';
if($home===''||!is_file($configPath)||!is_file($migration)){fwrite(STDERR,"Stripe migration blocked: config or SQL file missing.\n");exit(2);}
$config=require $configPath;$db=is_array($config)?($config['db']??[]):[];
if(($db['database']??'')!=='sb_playerhub_test'){fwrite(STDERR,"Stripe migration blocked: database is not sb_playerhub_test.\n");exit(3);}
try{
 $pdo=new PDO('mysql:host='.$db['host'].';port='.$db['port'].';dbname='.$db['database'].';charset=utf8mb4',$db['username'],$db['password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
 $required=['leonida_plus_subscriptions','leonida_plus_stripe_events'];$exists=[];foreach($required as $t){$q=$pdo->query('SHOW TABLES LIKE '.$pdo->quote($t));$exists[$t]=(bool)$q->fetchColumn();}
 if(count(array_filter($exists))===count($required)){echo "Stripe migration 007 already applied and verified.\n";exit(0);}
 if(count(array_filter($exists))>0)throw new RuntimeException('Partial Stripe migration detected; inspect before retrying.');
 $dir=$home.'/private/playerhub/backups';if(!is_dir($dir)&&!mkdir($dir,0700,true))throw new RuntimeException('Cannot create private backup directory.');
 $file=$dir.'/sb_playerhub_test-before-stripe-'.gmdate('Ymd-His').'-'.bin2hex(random_bytes(3)).'.sql';$h=fopen($file,'xb');if(!$h)throw new RuntimeException('Cannot create backup.');chmod($file,0600);
 $w=static function(string $s)use($h):void{if(fwrite($h,$s)===false)throw new RuntimeException('Backup write failed.');};
 try{
  $w("SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n");
  $tables=$pdo->query("SHOW FULL TABLES WHERE Table_type='BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
  foreach($tables as $tr){$name=(string)$tr[0];$qname=''.chr(96).str_replace(chr(96),chr(96).chr(96),$name).chr(96);$create=$pdo->query('SHOW CREATE TABLE '.$qname)->fetch(PDO::FETCH_NUM);$w("\nDROP TABLE IF EXISTS ".$qname.";\n".$create[1].";\n");
   $cols=$pdo->query('SHOW COLUMNS FROM '.$qname)->fetchAll(PDO::FETCH_ASSOC);$cols=array_values(array_filter($cols,fn($x)=>stripos((string)$x['Extra'],'GENERATED')===false));$names=array_map(fn($x)=>chr(96).str_replace(chr(96),chr(96).chr(96),(string)$x['Field']).chr(96),$cols);
   foreach($pdo->query('SELECT * FROM '.$qname)->fetchAll(PDO::FETCH_ASSOC) as $row){$vals=[];foreach($cols as $col){$v=$row[$col['Field']]??null;$type=strtolower((string)$col['Type']);$vals[]=$v===null?'NULL':(preg_match('/^(binary|varbinary|.*blob|bit)/',$type)?'0x'.bin2hex((string)$v):$pdo->quote((string)$v));}$w('INSERT INTO '.$qname.' ('.implode(',',$names).') VALUES ('.implode(',',$vals).");\n");}
  }
  $w("\nSET FOREIGN_KEY_CHECKS=1;\n");fclose($h);
 }catch(Throwable $e){if(is_resource($h))fclose($h);throw $e;}
 if(!is_file($file)||filesize($file)<1024)throw new RuntimeException('Full backup did not pass size validation.');
 $sql=file_get_contents($migration);if(!is_string($sql)||trim($sql)==='')throw new RuntimeException('Migration empty.');
 $sql=preg_replace('~^--.*$~m','',$sql);foreach(explode(';',$sql) as $stmt){$stmt=trim($stmt);if($stmt!=='')$pdo->exec($stmt);}
 foreach($required as $t)$pdo->query('SELECT * FROM '.$t.' LIMIT 0');
 echo "Stripe migration 007 applied and verified on sb_playerhub_test. Full backup: ".$file."\n";
}catch(Throwable $e){error_log('Stripe migration failed: '.get_class($e).' '.$e->getMessage());fwrite(STDERR,"Stripe migration failed; retained backup if completed. Inspect before retrying.\n");exit(4);}
