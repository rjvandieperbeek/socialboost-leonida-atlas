<?php
declare(strict_types=1);

require __DIR__ . '/../lib/LeonidaElite.php';

$pdo=new PDO(
    'mysql:host='.(getenv('DB_HOST')?:'127.0.0.1').';port='.(getenv('DB_PORT')?:'3306').';dbname='.(getenv('DB_NAME')?:'sb_elite_test').';charset=utf8mb4',
    getenv('DB_USER')?:'root',
    getenv('DB_PASSWORD')?:'test-root-password',
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]
);
$checks=0;
function expectElite(bool $condition,string $message):void{
    global $checks;$checks++;
    if(!$condition){fwrite(STDERR,"FAIL: {$message}\n");exit(1);}
}
function seedElitePlayer(PDO $pdo,string $email,int $xp,int $missions,array $categories):int{
    $u=$pdo->prepare('INSERT INTO users (email) VALUES (?)');$u->execute([$email]);$id=(int)$pdo->lastInsertId();
    $remaining=$xp;
    foreach($categories as $index=>$category){
        $amount=$index===0?$remaining-(count($categories)-1):1;
        $remaining-=$amount;
        $q=$pdo->prepare('INSERT INTO player_xp_events (user_id,event_type,xp_awarded) VALUES (?,?,?)');
        $q->execute([$id,$category,$amount]);
    }
    if($remaining>0){
        $q=$pdo->prepare("INSERT INTO player_xp_events (user_id,event_type,xp_awarded) VALUES (?,'daily_login',?)");
        $q->execute([$id,$remaining]);
    }
    for($i=0;$i<$missions;$i++){
        $q=$pdo->prepare('INSERT INTO player_missions (user_id,mission_id,reward_claimed_at) VALUES (?,?,UTC_TIMESTAMP())');
        $q->execute([$id,'test-mission-'.$i]);
    }
    return $id;
}

$belowXp=seedElitePlayer($pdo,'elite-xp@example.invalid',2499,15,['discovery','collectible','guide_step']);
$belowMissions=seedElitePlayer($pdo,'elite-missions@example.invalid',2500,14,['discovery','collectible','guide_step']);
$belowCategories=seedElitePlayer($pdo,'elite-categories@example.invalid',2500,15,['discovery','collectible']);
$eligible=seedElitePlayer($pdo,'elite-eligible@example.invalid',2500,15,['discovery','collectible','guide_step']);

expectElite(leonidaEliteProgress($pdo,$belowXp)['eligible']===false,'XP below threshold does not qualify');
expectElite(leonidaEliteProgress($pdo,$belowMissions)['eligible']===false,'fewer than 15 claimed missions do not qualify');
expectElite(leonidaEliteProgress($pdo,$belowCategories)['eligible']===false,'fewer than 3 activity categories do not qualify');
$before=leonidaEliteProgress($pdo,$eligible);
expectElite($before['eligible']===true,'all three criteria qualify');
expectElite($before['unlocked']===false,'eligibility is distinct from claiming the permanent status');

$claimed=leonidaEliteEvaluate($pdo,$eligible);
expectElite($claimed['unlocked']===true,'eligible player receives permanent Elite status');
expectElite(is_string($claimed['unlockedAt'])&&$claimed['unlockedAt']!=='','unlock timestamp is persisted');
$again=leonidaEliteEvaluate($pdo,$eligible);
expectElite($again['unlocked']===true&&$again['unlockedAt']===$claimed['unlockedAt'],'repeated evaluation is idempotent');

$pdo->prepare('DELETE FROM player_xp_events WHERE user_id=?')->execute([$eligible]);
$pdo->prepare('DELETE FROM player_missions WHERE user_id=?')->execute([$eligible]);
$afterLoss=leonidaEliteProgress($pdo,$eligible);
expectElite($afterLoss['unlocked']===true,'earned Elite status remains permanent after source totals change');

echo "Leonida Elite integration tests passed: {$checks} checks.\n";
