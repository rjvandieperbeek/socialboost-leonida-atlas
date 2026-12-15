<?php
declare(strict_types=1);
require_once __DIR__.'/../lib/LeonidaPlus.php';
$checks=0;
function plusCheck(bool $ok,string $label):void{global $checks;$checks++;if(!$ok){fwrite(STDERR,"FAIL: ".$label."\n");exit(1);}}
plusCheck(leonidaPlusEnabled([])===false,'feature flag defaults off');
plusCheck(leonidaPlusEnabled(['features'=>[]])===false,'missing flag remains off');
plusCheck(leonidaPlusEnabled(['features'=>['leonida_plus'=>1]])===false,'non-boolean flag remains off');
plusCheck(leonidaPlusEnabled(['features'=>['leonida_plus'=>true]])===true,'explicit boolean flag enables feature');
plusCheck(leonidaPlusEnabled(['features'=>['leonida_plus'=>1]])===false,'non-boolean flag remains off');
plusCheck(leonidaPlusEnabled(['features'=>['leonida_plus'=>true]])===true,'explicit boolean flag enables feature');
plusCheck(leonidaPlusEnabled(['features'=>['leonida_plus'=>false]])===false,'explicit false disables feature');

plusCheck(leonidaPlusValidVotes(['bewaren','inzicht','stijl']),'accepts exactly three allowed votes');
plusCheck(!leonidaPlusValidVotes(['bewaren','inzicht']),'rejects fewer than three votes');
plusCheck(!leonidaPlusValidVotes(['bewaren','inzicht','stijl','rust']),'rejects more than three votes');
plusCheck(!leonidaPlusValidVotes(['bewaren','bewaren','stijl']),'rejects duplicate votes');
plusCheck(!leonidaPlusValidVotes(['bewaren','inzicht','unknown']),'rejects unknown vote keys');
plusCheck(!leonidaPlusValidVotes(['bewaren','inzicht',['stijl']]),'rejects nested vote values');
plusCheck(!leonidaPlusValidVotes('bewaren,inzicht,stijl'),'rejects non-array vote input');

plusCheck(leonidaPlusValidPoll('0-1',true),'accepts lowest price band and true');
plusCheck(leonidaPlusValidPoll('more',false),'accepts highest price band and false');
plusCheck(leonidaPlusValidPoll('2-4',0),'accepts integer false from JSON clients');
plusCheck(leonidaPlusValidPoll('4-6',1),'accepts integer true from JSON clients');
plusCheck(!leonidaPlusValidPoll('free',true),'rejects unknown price band');
plusCheck(!leonidaPlusValidPoll('2-4','yes'),'rejects string boolean values');
plusCheck(!leonidaPlusValidPoll(null,false),'rejects missing price band');

plusCheck(leonidaPlusAllowedEvent('page_view'),'allows page view event');
plusCheck(leonidaPlusAllowedEvent('poll_answered'),'allows poll event');
plusCheck(!leonidaPlusAllowedEvent('purchase'),'rejects purchase tracking event');
plusCheck(!leonidaPlusAllowedEvent(['page_view']),'rejects non-string event');
echo "Leonida+ tests passed: ".$checks." checks.\n";

