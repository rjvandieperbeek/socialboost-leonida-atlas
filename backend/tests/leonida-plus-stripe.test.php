<?php
declare(strict_types=1);
require_once __DIR__.'/../lib/LeonidaPlus.php';
require_once __DIR__.'/../lib/LeonidaPlusStripe.php';
$n=0;function stripeCheck(bool $ok,string $label):void{global $n;$n++;if(!$ok){fwrite(STDERR,"FAIL: ".$label."\n");exit(1);}}
stripeCheck(!leonidaStripeBillingEnabled([]),'billing feature flag defaults off');
stripeCheck(!leonidaStripeBillingEnabled(['features'=>['leonida_plus_billing'=>true]]),'paid billing stays disabled even if a stale private flag is enabled');
stripeCheck(!leonidaPlusEnabled(['features'=>['leonida_plus_billing'=>true]]),'billing flag does not enable public research');
stripeCheck(!leonidaStripeConfig([])['enabled'],'Stripe defaults off');
stripeCheck(!leonidaStripeConfig(['stripe'=>['enabled'=>true,'secret_key'=>'sk_live_x','price_id'=>'price_123','webhook_secret'=>'whsec_x']])['enabled'],'live keys blocked during test phase');
$stripe=leonidaStripeConfig(['stripe'=>['enabled'=>true,'secret_key'=>'sk_test_abc','price_id'=>'price_123','webhook_secret'=>'whsec_abc']]);
stripeCheck($stripe['enabled'],'valid test configuration enabled');
stripeCheck(leonidaStripePriceMatches(['active'=>true,'unit_amount'=>799,'currency'=>'eur','tax_behavior'=>'inclusive','recurring'=>['interval'=>'month','interval_count'=>1]]),'approved €7.99 inclusive monthly price accepted');
stripeCheck(!leonidaStripePriceMatches(['active'=>true,'unit_amount'=>799,'currency'=>'eur','tax_behavior'=>'exclusive','recurring'=>['interval'=>'month','interval_count'=>1]]),'exclusive tax price rejected');
stripeCheck(!leonidaStripePriceMatches(['active'=>true,'unit_amount'=>800,'currency'=>'eur','tax_behavior'=>'inclusive','recurring'=>['interval'=>'month','interval_count'=>1]]),'wrong amount rejected');
stripeCheck(!leonidaStripePriceMatches(['active'=>true,'unit_amount'=>799,'currency'=>'eur','tax_behavior'=>'inclusive','recurring'=>['interval'=>'year','interval_count'=>1]]),'annual price rejected');
stripeCheck(!leonidaStripePriceMatches(['active'=>false,'unit_amount'=>799,'currency'=>'eur','tax_behavior'=>'inclusive','recurring'=>['interval'=>'month','interval_count'=>1]]),'inactive price rejected');
$payload='{"id":"evt_test","type":"customer.subscription.updated","data":{"object":{"id":"sub_123","customer":"cus_123","status":"active","metadata":{"playerhub_user_id":"42"}}}}';
$timestamp=time();$sig=hash_hmac('sha256',$timestamp.'.'.$payload,'whsec_abc');
stripeCheck(leonidaStripeVerifySignature($payload,'t='.$timestamp.',v1='.$sig,'whsec_abc'),'valid webhook signature accepted');
stripeCheck(!leonidaStripeVerifySignature($payload,'t='.$timestamp.',v1='.str_repeat('a',64),'whsec_abc'),'invalid signature rejected');
stripeCheck(!leonidaStripeVerifySignature($payload,'t='.(time()-1000).',v1='.$sig,'whsec_abc'),'stale webhook rejected');
echo "Leonida+ Stripe tests passed: ".$n." assertions.\n";
