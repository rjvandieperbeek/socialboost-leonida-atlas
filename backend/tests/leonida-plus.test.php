<?php
declare(strict_types=1);
require_once __DIR__.'/../lib/LeonidaPlus.php';
$checks=0;
function plusCheck(bool $ok,string $label):void{global $checks;$checks++;if(!$ok){fwrite(STDERR,"FAIL: ".$label."\n");exit(1);}}
plusCheck(leonidaPlusEnabled([])===false,'feature flag defaults off');
plusCheck(leonidaPlusEnabled(['features'=>[]])===false,'missing flag remains off');
plusCheck(leonidaPlusEnabled(['features'=>['leonida_plus'=>1]])===false,'non-boolean flag remains off');
plusCheck(leonidaPlusEnabled(['features'=>['leonida_plus'=>true]])===true,'explicit boolean flag enables feature');
plusCheck(leonidaPlusEnabled(['features'=>['leonida_plus'=>false]])===false,'explicit false disables feature');
echo "Leonida+ feature flag tests passed: ".$checks." checks.\n";
