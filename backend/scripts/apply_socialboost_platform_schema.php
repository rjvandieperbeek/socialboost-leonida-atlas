<?php
declare(strict_types=1);

/*
 * Applies the additive community + earned-Elite schema to isolated staging only.
 * A full private database dump is verified before either migration is applied.
 * Usage: php apply_socialboost_platform_schema.php 008_community_discussions.sql 009_leonida_elite.sql 010_progress_source_attribution.sql
 */
$home=rtrim((string)getenv('HOME'),'/');
$configPath=$home.'/private/playerhub/config.php';
$allowed=['008_community_discussions.sql','009_leonida_elite.sql','010_progress_source_attribution.sql'];
$migrations=array_slice($argv,1);
if($home===''||!is_file($configPath)||count($migrations)!==3){
    fwrite(STDERR,"SocialBoost platform migration blocked: private config or migration arguments are missing.\n");exit(2);
}
foreach($migrations as $migration){
    if(!in_array(basename($migration),$allowed,true)||!is_file($migration)){
        fwrite(STDERR,"SocialBoost platform migration blocked: an unapproved migration file was supplied.\n");exit(2);
    }
}
$config=require $configPath;
$db=is_array($config)?($config['db']??[]):[];
if(($db['database']??'')!=='sb_playerhub_test'){
    fwrite(STDERR,"SocialBoost platform migration blocked: database scope is not sb_playerhub_test.\n");exit(3);
}
try{
    $pdo=new PDO(
        'mysql:host='.$db['host'].';port='.$db['port'].';dbname='.$db['database'].';charset=utf8mb4',
        $db['username'],$db['password'],
        [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]
    );
    $required=[
        'player_community_posts'=>['id','owner_user_id','category','title','body','link_url','status','created_at'],
        'player_community_comments'=>['id','post_id','owner_user_id','parent_comment_id','body','status'],
        'player_community_reactions'=>['post_id','user_id','reaction_type'],
        'player_community_post_reports'=>['id','reporter_user_id','post_id','comment_id','reason','status'],
        'player_community_rate_limits'=>['user_id','action_key','window_started_at','action_count'],
        'player_elite_unlocks'=>['user_id','criteria_version','unlocked_at','total_xp_at_unlock','completed_missions_at_unlock','activity_categories_at_unlock'],
        'player_xp_claims'=>['user_id','source_system','status']
    ];
    $verify=static function(PDO $pdo,array $required):void{
        foreach($required as $table=>$columns){
            $check=$pdo->query('SHOW COLUMNS FROM '.$table);
            $found=array_column($check->fetchAll(PDO::FETCH_ASSOC),'Field');
            foreach($columns as $column)if(!in_array($column,$found,true))throw new RuntimeException('Schema verification failed for '.$table.'.'.$column);
        }
    };
    try{
        $verify($pdo,$required);
        echo "SocialBoost community, Leonida Elite and XP source-attribution schema already exists and passed verification on sb_playerhub_test.\\n";
        exit(0);
    }catch(Throwable $schemaNotReady){
        // Apply the approved additive migrations after the verified backup below.
    }
    $claimsTable=$pdo->query("SHOW TABLES LIKE 'player_xp_claims'")->fetchColumn();
    if(!$claimsTable)throw new RuntimeException('Progression v2 claim table is required before source attribution can be installed.');

    $backupDir=$home.'/private/playerhub/backups';
    if(!is_dir($backupDir)&&!mkdir($backupDir,0700,true))throw new RuntimeException('Unable to create private database backup directory.');
    $backup=$backupDir.'/sb_playerhub_test-before-socialboost-platform-'.gmdate('Ymd-His').'-'.bin2hex(random_bytes(3)).'.sql';
    $handle=fopen($backup,'xb');
    if(!$handle)throw new RuntimeException('Unable to create private full database backup.');
    chmod($backup,0600);
    $write=static function(string $chunk)use($handle):void{if(fwrite($handle,$chunk)===false)throw new RuntimeException('Database backup write failed.');};
    try{
        $write("-- Full PDO backup of isolated sb_playerhub_test before SocialBoost platform migrations.\nSET NAMES utf8mb4;\nSET time_zone = '+00:00';\nSET FOREIGN_KEY_CHECKS=0;\n");
        $tables=$pdo->query("SHOW FULL TABLES WHERE Table_type='BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
        $quoteIdentifier=static fn(string $name):string=>chr(96).str_replace(chr(96),chr(96).chr(96),$name).chr(96);
        foreach($tables as $tableRow){
            $table=(string)$tableRow[0];$quoted=$quoteIdentifier($table);
            $create=$pdo->query('SHOW CREATE TABLE '.$quoted)->fetch(PDO::FETCH_NUM);
            if(!isset($create[1]))throw new RuntimeException('Unable to read a table definition for backup.');
            $write("\nDROP TABLE IF EXISTS ".$quoted.";\n".$create[1].";\n");
            $columns=$pdo->query('SHOW COLUMNS FROM '.$quoted)->fetchAll(PDO::FETCH_ASSOC);
            $columns=array_values(array_filter($columns,static fn($column)=>stripos((string)$column['Extra'],'GENERATED')===false));
            $names=array_map(static fn($column)=>$quoteIdentifier((string)$column['Field']),$columns);
            foreach($pdo->query('SELECT * FROM '.$quoted)->fetchAll(PDO::FETCH_ASSOC) as $row){
                $values=[];
                foreach($columns as $column){
                    $name=(string)$column['Field'];$value=$row[$name]??null;
                    if($value===null){$values[]='NULL';continue;}
                    $type=strtolower((string)$column['Type']);
                    $values[]=preg_match('/^(binary|varbinary|tinyblob|blob|mediumblob|longblob|bit)/',$type)
                        ?'0x'.bin2hex((string)$value):$pdo->quote((string)$value);
                }
                $write('INSERT INTO '.$quoted.' ('.implode(',',$names).') VALUES ('.implode(',',$values).");\n");
            }
        }
        $write("\nSET FOREIGN_KEY_CHECKS=1;\n");
        fclose($handle);
    }catch(Throwable $error){if(is_resource($handle))fclose($handle);throw $error;}
    if(!is_file($backup)||filesize($backup)<1024)throw new RuntimeException('Full staging database backup did not pass its size check.');

    foreach($migrations as $migration){
        if(basename($migration)==='010_progress_source_attribution.sql'){
            $columnCheck=$pdo->query("SHOW COLUMNS FROM player_xp_claims LIKE 'source_system'");
            if($columnCheck->fetch())continue;
        }
        $sql=file_get_contents($migration);
        if(!is_string($sql)||trim($sql)==='')throw new RuntimeException('Migration file is empty.');
        $sql=preg_replace('~^--.*$~m','',$sql);
        foreach(explode(';',$sql) as $statement){
            $statement=trim($statement);
            if($statement!=='')$pdo->exec($statement);
        }
    }
    $verify($pdo,$required);
    echo "SocialBoost community, Leonida Elite and XP source-attribution migrations applied and verified on sb_playerhub_test. Full private backup: ".$backup."\n";
}catch(Throwable $error){
    error_log('SocialBoost platform staging migration failed: '.get_class($error).' '.$error->getCode().' '.$error->getMessage());
    fwrite(STDERR,"SocialBoost platform migration failed. Any completed private backup was retained; inspect before retrying. No production database was touched.\n");
    exit(4);
}
