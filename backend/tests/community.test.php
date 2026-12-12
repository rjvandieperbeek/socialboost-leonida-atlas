<?php
declare(strict_types=1);

define('SB_PLAYERHUB_TESTING', true);
require __DIR__ . '/../public/api/v1/index.php';

$tests=0;
function checkCommunity(bool $condition,string $message):void{
    global $tests;$tests++;
    if(!$condition){fwrite(STDERR,"FAIL: {$message}\n");exit(1);}
}
$discovery=communityCleanShare([
  'resourceType'=>'discovery','resourceId'=>'locations/vice-city','title'=>'Mijn ontdekking',
  'items'=>[['id'=>'locations/vice-city','label'=>'Vice City','category'=>'Locatie']]
]);
checkCommunity($discovery['type']==='discovery','single discoveries remain shareable');
$collection=communityCleanShare([
  'resourceType'=>'collection','resourceId'=>'collection:test-123','title'=>'Mijn favoriete plekken',
  'items'=>[
    ['id'=>'locations/vice-city','label'=>'Vice City','category'=>'Locatie'],
    ['id'=>'locations/port-gellhorn','label'=>'Port Gellhorn','category'=>'Locatie']
  ]
]);
checkCommunity(count($collection['payload']['items'])===2,'collections accept a curated list of multiple items');
$achievement=communityCleanShare([
  'resourceType'=>'achievement','resourceId'=>'first-steps','title'=>'Achievement: Eerste stappen',
  'items'=>[['id'=>'first-steps','label'=>'Eerste stappen','category'=>'Achievement']]
]);
checkCommunity($achievement['type']==='achievement','unlocked achievements have a dedicated share type');
$rejected=false;
try{
  communityCleanShare(['resourceType'=>'achievement','resourceId'=>'../secret','title'=>'Invalid','items'=>[['id'=>'../secret','label'=>'Invalid']]]);
}catch(Throwable $e){$rejected=true;}
checkCommunity($rejected,'path traversal is rejected for achievement shares');
$rejected=false;
try{
  communityCleanShare(['resourceType'=>'collection','resourceId'=>'collection:empty','title'=>'Empty','items'=>[]]);
}catch(Throwable $e){$rejected=true;}
checkCommunity($rejected,'empty collections cannot be shared');
echo "Community share validation tests passed: {$tests} checks.\n";
