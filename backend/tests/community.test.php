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
checkCommunity(communityFindNodeById(['id'=>'achievement-one'],'achievement-one')!==null,'nested share item identity is recognized');
checkCommunity(communityFindNodeById(['id'=>'achievement-one'],'achievement-two')===null,'unrelated achievement identity is not recognized');
$foundCollection=communityFindCollectionById([
  'saved-one'=>['id'=>'collection:one','title'=>'Eerste collectie'],
  'saved-two'=>['id'=>'collection:two','title'=>'Tweede collectie']
],'collection:two');
checkCommunity(($foundCollection['title'] ?? '')==='Tweede collectie','saved collections are found by their canonical ID');
checkCommunity(communityFindCollectionById(['saved-one'=>['id'=>'collection:one']],'missing')===null,'unknown collection IDs are rejected by lookup');

$sanitized=communityCleanShare([
  'resourceType'=>'collection','resourceId'=>'collection:curated-1','title'=>'  Mijn verzameling  ',
  'ownerUserId'=>999,'status'=>'approved',
  'items'=>[
    ['id'=>'locations/vice-city','label'=>' Vice City ','category'=>' Locatie ','html'=>'<script>alert(1)</script>'],
    ['id'=>'locations/port-gellhorn','label'=>'Port Gellhorn','category'=>'Locatie','ownerUserId'=>999]
  ]
]);
checkCommunity($sanitized['title']==='Mijn verzameling','share titles are trimmed before storage');
checkCommunity(!array_key_exists('ownerUserId',$sanitized),'client-supplied ownership fields are discarded');
checkCommunity(count($sanitized['payload']['items'])===2,'a curated collection retains both selected discoveries');
checkCommunity(array_keys($sanitized['payload']['items'][0])===['id','label','category'],'shared items expose only allowlisted fields');
checkCommunity($sanitized['payload']['items'][0]['label']==='Vice City','shared labels are trimmed before storage');
echo "Community share validation tests passed: {$tests} checks.\n";
