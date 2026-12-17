<?php
declare(strict_types=1);

/**
 * Leonida+ Stripe subscription adapter.
 * Uses Stripe-hosted Checkout and Billing Portal. Secrets are private server config only.
 * Test mode is enforced until an explicit, reviewed live-mode release.
 */
function leonidaStripeBillingEnabled(array $config): bool {
    // SocialBoost uses earned Elite progression, not paid memberships. Keep Checkout and Portal disabled.
    return false;
}
function leonidaStripeConfig(array $config): array {
    $s=$config['stripe']??[];
    $secret=(string)($s['secret_key']??'');
    $price=(string)($s['price_id']??'');
    $webhook=(string)($s['webhook_secret']??'');
    $enabled=($s['enabled']??false)===true
        && str_starts_with($secret,'sk_test_')
        && preg_match('/^price_[A-Za-z0-9]+$/',$price)===1
        && str_starts_with($webhook,'whsec_');
    return ['enabled'=>$enabled,'secret'=>$secret,'price'=>$price,'webhook'=>$webhook,
        'success_url'=>(string)($s['success_url']??'https://player-test.socialboost.nl/#/premium?checkout=success'),
        'cancel_url'=>(string)($s['cancel_url']??'https://player-test.socialboost.nl/#/premium?checkout=cancelled'),
        'return_url'=>(string)($s['return_url']??'https://player-test.socialboost.nl/#/premium')];
}
function leonidaStripeApi(array $stripe,string $method,string $path,array $params=[]): array {
    if(!function_exists('curl_init')) throw new RuntimeException('Stripe vereist de PHP cURL-extensie.');
    $ch=curl_init('https://api.stripe.com/v1/'.$path);
    curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CUSTOMREQUEST=>$method,
        CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$stripe['secret'],'Content-Type: application/x-www-form-urlencoded'],
        CURLOPT_CONNECTTIMEOUT=>8,CURLOPT_TIMEOUT=>20]);
    if($params) curl_setopt($ch,CURLOPT_POSTFIELDS,http_build_query($params));
    $body=curl_exec($ch);$status=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);$err=curl_error($ch);curl_close($ch);
    if(!is_string($body)||$status<200||$status>=300) {
        error_log('Leonida Stripe API failure. HTTP='.$status.' transport='.($err!==''?'yes':'no'));
        throw new RuntimeException('Stripe is tijdelijk niet bereikbaar. Probeer het later opnieuw.');
    }
    $json=json_decode($body,true);
    if(!is_array($json)) throw new RuntimeException('Stripe gaf een ongeldig antwoord.');
    return $json;
}
function leonidaStripePriceMatches(array $price): bool {
    $recurring=$price['recurring']??[];
    return ($price['active']??false)===true
        && (int)($price['unit_amount']??0)===799
        && strtolower((string)($price['currency']??''))==='eur'
        && ($price['tax_behavior']??'')==='inclusive'
        && is_array($recurring)
        && ($recurring['interval']??'')==='month'
        && (int)($recurring['interval_count']??0)===1;
}
function leonidaStripeVerifySignature(string $payload,string $header,string $secret,int $tolerance=300): bool {
    if(!preg_match('/(?:^|,)t=(\d+)(?:,|$)/',$header,$tm)) return false;
    $timestamp=(int)$tm[1];if(abs(time()-$timestamp)>$tolerance)return false;
    preg_match_all('/(?:^|,)v1=([a-f0-9]{64})(?:,|$)/',$header,$matches);
    if(empty($matches[1]))return false;
    $expected=hash_hmac('sha256',$timestamp.'.'.$payload,$secret);
    foreach($matches[1] as $signature)if(hash_equals($expected,$signature))return true;
    return false;
}
function leonidaStripeApplyEvent(PDO $pdo,array $event): void {
    $eventId=(string)($event['id']??'');$type=(string)($event['type']??'');$object=$event['data']['object']??[];
    if($eventId===''||!is_array($object))throw new RuntimeException('Ongeldig Stripe-event.');
    $pdo->beginTransaction();
    try {
        $ins=$pdo->prepare('INSERT IGNORE INTO leonida_plus_stripe_events (event_id,event_type) VALUES (?,?)');
        $ins->execute([$eventId,$type]);
        if($ins->rowCount()===0){$pdo->commit();return;}
        $userId=(int)($object['metadata']['playerhub_user_id']??0);
        if($type==='checkout.session.completed'){
            $subId=(string)($object['subscription']??'');$customer=(string)($object['customer']??'');
            if($userId>0&&$subId!==''&&$customer!==''){
                $q=$pdo->prepare("INSERT INTO leonida_plus_subscriptions (account_user_id,stripe_customer_id,stripe_subscription_id,status) VALUES (?,?,?,'incomplete') ON DUPLICATE KEY UPDATE stripe_customer_id=VALUES(stripe_customer_id),stripe_subscription_id=VALUES(stripe_subscription_id)");
                $q->execute([$userId,$customer,$subId]);
            }
        } elseif(str_starts_with($type,'customer.subscription.')){
            $subId=(string)($object['id']??'');$customer=(string)($object['customer']??'');
            if($userId<=0){$q=$pdo->prepare('SELECT account_user_id FROM leonida_plus_subscriptions WHERE stripe_subscription_id=? LIMIT 1');$q->execute([$subId]);$userId=(int)$q->fetchColumn();}
            if($userId>0&&$subId!==''){
                $status=$type==='customer.subscription.deleted'?'canceled':(string)($object['status']??'incomplete');
                $periodEnd=isset($object['current_period_end'])?gmdate('Y-m-d H:i:s',(int)$object['current_period_end']):null;
                $cancel=(int)(bool)($object['cancel_at_period_end']??false);
                $q=$pdo->prepare('INSERT INTO leonida_plus_subscriptions (account_user_id,stripe_customer_id,stripe_subscription_id,status,current_period_end,cancel_at_period_end) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE stripe_customer_id=VALUES(stripe_customer_id),status=VALUES(status),current_period_end=VALUES(current_period_end),cancel_at_period_end=VALUES(cancel_at_period_end)');
                $q->execute([$userId,$customer,$subId,$status,$periodEnd,$cancel]);
            }
        } elseif($type==='invoice.payment_failed'){
            $subId=(string)($object['subscription']??'');
            if($subId!==''){$q=$pdo->prepare("UPDATE leonida_plus_subscriptions SET status='past_due' WHERE stripe_subscription_id=?");$q->execute([$subId]);}
        }
        $pdo->commit();
    } catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();throw $e;}
}
function leonidaStripeHandle(PDO $pdo,array $config,string $method,string $path): void {
    $base='/api/v1/leonida-plus/stripe';
    if($path===$base.'/webhook'&&$method==='POST'){
        $stripe=leonidaStripeConfig($config);if(!$stripe['enabled'])fail(503,'STRIPE_NOT_CONFIGURED','Stripe Test Mode is nog niet geconfigureerd.');
        $payload=file_get_contents('php://input')?:'';$signature=(string)($_SERVER['HTTP_STRIPE_SIGNATURE']??'');
        if($payload===''||!leonidaStripeVerifySignature($payload,$signature,$stripe['webhook']))fail(400,'STRIPE_SIGNATURE_INVALID','Ongeldige Stripe-webhookhandtekening.');
        $event=json_decode($payload,true);if(!is_array($event))fail(400,'STRIPE_EVENT_INVALID','Ongeldig Stripe-event.');
        try{leonidaStripeApplyEvent($pdo,$event);}catch(Throwable $e){error_log('Leonida Stripe webhook processing failed: '.get_class($e));fail(500,'STRIPE_WEBHOOK_FAILED','Webhook kon niet worden verwerkt.');}
        respond(200,['received'=>true]);
    }
    if(!str_starts_with($path,$base.'/'))return;
    $billingEnabled=leonidaStripeBillingEnabled($config);
    $stripe=leonidaStripeConfig($config);
    if($path===$base.'/status'&&$method==='GET'){
        $user=currentUser($pdo);$data=['available'=>$billingEnabled&&$stripe['enabled'],'authenticated'=>(bool)($user&&$user['status']==='active'&&$user['email_verified_at']),'subscription'=>null];
        if($data['authenticated']){$q=$pdo->prepare('SELECT status,current_period_end,cancel_at_period_end FROM leonida_plus_subscriptions WHERE account_user_id=? LIMIT 1');$q->execute([(int)$user['id']]);$data['subscription']=$q->fetch(PDO::FETCH_ASSOC)?:null;}
        respond(200,['ok'=>true,'data'=>$data]);
    }
    if(!$billingEnabled)fail(404,'LEONIDA_PLUS_BILLING_DISABLED','Leonida+ betalingen zijn nog niet ingeschakeld.');
    if(!$stripe['enabled'])fail(503,'STRIPE_NOT_CONFIGURED','Leonida+ betalingen zijn nog niet geconfigureerd.');
    if($method!=='POST')return;
    requireCsrf();$user=requireUser($pdo);
    if($path===$base.'/checkout'){
        $q=$pdo->prepare("SELECT stripe_subscription_id,status FROM leonida_plus_subscriptions WHERE account_user_id=? LIMIT 1");$q->execute([(int)$user['id']]);$existing=$q->fetch(PDO::FETCH_ASSOC);
        if($existing&&in_array($existing['status'],['active','trialing','past_due','incomplete'],true))fail(409,'SUBSCRIPTION_EXISTS','Er bestaat al een abonnement of betaalpoging. Beheer dit via je abonnement.');
        try{
            $configuredPrice=leonidaStripeApi($stripe,'GET','prices/'.rawurlencode($stripe['price']));
            if(!leonidaStripePriceMatches($configuredPrice))fail(503,'STRIPE_PRICE_MISMATCH','De ingestelde Stripe-prijs moet actief zijn en exact €7,99 per maand inclusief btw bedragen.');
            $session=leonidaStripeApi($stripe,'POST','checkout/sessions',[
            'mode'=>'subscription','line_items'=>[['price'=>$stripe['price'],'quantity'=>1]],
            'customer_email'=>(string)$user['email'],'client_reference_id'=>(string)$user['id'],
            'metadata'=>['playerhub_user_id'=>(string)$user['id']],
            'subscription_data'=>['metadata'=>['playerhub_user_id'=>(string)$user['id']]],
            'success_url'=>$stripe['success_url'],'cancel_url'=>$stripe['cancel_url'],'locale'=>'nl']);
        }catch(Throwable $e){fail(502,'STRIPE_CHECKOUT_FAILED',$e->getMessage());}
        $url=(string)($session['url']??'');if(!filter_var($url,FILTER_VALIDATE_URL)||!str_starts_with($url,'https://checkout.stripe.com/'))fail(502,'STRIPE_CHECKOUT_URL_INVALID','Stripe kon geen veilige betaallink aanmaken.');
        respond(200,['ok'=>true,'data'=>['url'=>$url]]);
    }
    if($path===$base.'/portal'){
        $q=$pdo->prepare('SELECT stripe_customer_id FROM leonida_plus_subscriptions WHERE account_user_id=? LIMIT 1');$q->execute([(int)$user['id']]);$customer=(string)$q->fetchColumn();
        if($customer==='')fail(404,'STRIPE_CUSTOMER_NOT_FOUND','Er is nog geen Stripe-abonnement gekoppeld aan je account.');
        try{$portal=leonidaStripeApi($stripe,'POST','billing_portal/sessions',['customer'=>$customer,'return_url'=>$stripe['return_url']]);}
        catch(Throwable $e){fail(502,'STRIPE_PORTAL_FAILED',$e->getMessage());}
        $url=(string)($portal['url']??'');if(!filter_var($url,FILTER_VALIDATE_URL)||!str_starts_with($url,'https://billing.stripe.com/'))fail(502,'STRIPE_PORTAL_URL_INVALID','Stripe kon geen veilige beheerlink aanmaken.');
        respond(200,['ok'=>true,'data'=>['url'=>$url]]);
    }
}
