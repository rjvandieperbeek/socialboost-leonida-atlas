<?php
declare(strict_types=1);

/*
 * Leonida+ opt-in research API. Loaded by the existing Player Hub API only.
 * Feature flag is private-config controlled and fails closed.
 */
function leonidaPlusEnabled(array $config): bool {
    return ($config['features']['leonida_plus'] ?? false) === true;
}
function leonidaPlusValidVotes(mixed $choices): bool {
    if (!is_array($choices) || count($choices) !== 3) return false;
    $allowed = ['bewaren','inzicht','stijl','streak_freezes','rust'];
    foreach ($choices as $choice) {
        if (!is_string($choice) || !in_array($choice, $allowed, true)) return false;
    }
    return count(array_unique($choices, SORT_STRING)) === 3;
}
function leonidaPlusValidPoll(mixed $priceBand, mixed $foundersInterest): bool {
    return is_string($priceBand)
        && in_array($priceBand, ['0-1','1-2','2-4','4-6','more'], true)
        && in_array($foundersInterest, [true,false,0,1], true);
}
function leonidaPlusAllowedEvent(mixed $event): bool {
    return is_string($event)
        && in_array($event, ['page_view','waitlist_started','waitlist_confirmed','vote_cast','poll_answered'], true);
}
function leonidaPlusRate(PDO $pdo, string $identity, string $action, int $limit, int $seconds): void {
    // Seed the composite key before taking the row lock so concurrent first requests
    // cannot race into duplicate inserts and bypass the rate counter.
    $seed=$pdo->prepare('INSERT IGNORE INTO leonida_plus_rate_limits (identity_hash,action_key,window_started_at,action_count) VALUES (?,?,UTC_TIMESTAMP(),0)');
    $seed->execute([$identity,$action]);
    $q=$pdo->prepare('SELECT window_started_at,action_count FROM leonida_plus_rate_limits WHERE identity_hash=? AND action_key=? FOR UPDATE');
    $pdo->beginTransaction();
    try {
        $q->execute([$identity,$action]); $row=$q->fetch();
        if (!$row) {
            $i=$pdo->prepare('INSERT INTO leonida_plus_rate_limits (identity_hash,action_key,window_started_at,action_count) VALUES (?,?,UTC_TIMESTAMP(),1)');
            $i->execute([$identity,$action]);
        } else {
            $started=strtotime((string)$row['window_started_at'].' UTC') ?: 0;
            if ($started+$seconds<=time()) {
                $u=$pdo->prepare('UPDATE leonida_plus_rate_limits SET window_started_at=UTC_TIMESTAMP(),action_count=1 WHERE identity_hash=? AND action_key=?');
                $u->execute([$identity,$action]);
            } elseif ((int)$row['action_count'] >= $limit) {
                $pdo->rollBack(); fail(429,'LEONIDA_PLUS_RATE_LIMIT','Je doet dit te vaak. Probeer het later opnieuw.');
            } else {
                $u=$pdo->prepare('UPDATE leonida_plus_rate_limits SET action_count=action_count+1 WHERE identity_hash=? AND action_key=?');
                $u->execute([$identity,$action]);
            }
        }
        $pdo->commit();
    } catch(Throwable $e) { if($pdo->inTransaction())$pdo->rollBack(); throw $e; }
}
function leonidaPlusEvent(PDO $pdo, string $event, ?string $identity): void {
    if(!leonidaPlusAllowedEvent($event)) return;
    $q=$pdo->prepare('INSERT INTO leonida_plus_events (event_key,identity_hash,consent_at) VALUES (?,?,UTC_TIMESTAMP())');
    $q->execute([$event,$identity]);
}
function leonidaPlusIdentity(PDO $pdo, array $data): string {
    $user=currentUser($pdo);
    if($user && $user['status']==='active' && $user['email_verified_at']) {
        $linked=$pdo->prepare("SELECT identity_hash FROM leonida_plus_waitlist WHERE status='confirmed' AND (account_user_id=? OR email_normalized=?) LIMIT 1");
        $linked->execute([(int)$user['id'],strtolower((string)$user['email'])]); $stored=(string)$linked->fetchColumn();
        if(preg_match('/^[a-f0-9]{64}$/',$stored)) return $stored;
        return hash('sha256','account:'.(string)$user['id']);
    }
    $proof=(string)($data['voteProof'] ?? '');
    if(!preg_match('/^[a-f0-9]{64}$/',$proof)) fail(401,'LEONIDA_PLUS_CONFIRM_EMAIL','Bevestig eerst je e-mailadres via de wachtlijst.');
    $q=$pdo->prepare("SELECT id,account_user_id,identity_hash FROM leonida_plus_waitlist WHERE vote_hash=? AND status='confirmed' LIMIT 1");
    $q->execute([hash('sha256',$proof)]); $row=$q->fetch();
    if(!$row) fail(401,'LEONIDA_PLUS_CONFIRM_EMAIL','De bevestiging is ongeldig. Meld je opnieuw aan.');
    return preg_match('/^[a-f0-9]{64}$/',(string)$row['identity_hash']) ? (string)$row['identity_hash'] : ($row['account_user_id'] ? hash('sha256','account:'.(string)$row['account_user_id']) : hash('sha256','email:'.(string)$row['id']));
}
function leonidaPlusHandle(PDO $pdo,array $config,string $method,string $path): void {
    if($path==='/api/v1/leonida-plus/status' && $method==='GET') {
        if(!leonidaPlusEnabled($config)) respond(200,['ok'=>true,'data'=>['enabled'=>false]]);
        leonidaPlusRate($pdo,hash('sha256','ip:'.(string)($_SERVER['REMOTE_ADDR']??'unknown')),'status',120,3600);
        $rows=$pdo->query('SELECT feature_key,COUNT(*) AS total FROM leonida_plus_votes GROUP BY feature_key')->fetchAll();
        $counts=['bewaren'=>0,'inzicht'=>0,'stijl'=>0,'streak_freezes'=>0,'rust'=>0];
        foreach($rows as $row) $counts[$row['feature_key']]=(int)$row['total'];
        respond(200,['ok'=>true,'data'=>['enabled'=>true,'votes'=>$counts]]);
    }
    if(!str_starts_with($path,'/api/v1/leonida-plus/')) return;
    if(!leonidaPlusEnabled($config) && !in_array($path,['/api/v1/leonida-plus/unsubscribe','/api/v1/leonida-plus/erase','/api/v1/leonida-plus/analytics'],true)) fail(404,'LEONIDA_PLUS_DISABLED','Leonida+ is nog niet ingeschakeld.');
    if($method==='POST' && $path==='/api/v1/leonida-plus/waitlist') {
        requireCsrf(); $data=requestJson();
        if(trim((string)($data['website']??''))!=='') respond(202,['ok'=>true,'data'=>['message'=>'Als aanmelden mogelijk is, ontvang je bericht.']]);
        $email=strtolower(trim((string)($data['email']??'')));
        if(!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($email)>254) fail(400,'INVALID_EMAIL','Vul een geldig e-mailadres in.');
        if(($data['consent']??false)!==true) fail(400,'CONSENT_REQUIRED','Geef expliciet toestemming om je aan te melden.');
        $ip=(string)($_SERVER['REMOTE_ADDR']??'unknown');
        leonidaPlusRate($pdo,hash('sha256','ip:'.$ip),'waitlist',5,3600);
        $user=currentUser($pdo);
        if($user && (strtolower((string)$user['email'])!==$email || $user['status']!=='active' || !$user['email_verified_at'])) fail(400,'ACCOUNT_EMAIL_MISMATCH','Gebruik het bevestigde e-mailadres van je ingelogde account.');
        $linkedUserId=$user?(int)$user['id']:null;
        if(!$linkedUserId){$accountLookup=$pdo->prepare("SELECT id FROM users WHERE email=? AND status='active' AND email_verified_at IS NOT NULL LIMIT 1");$accountLookup->execute([$email]);$found=$accountLookup->fetchColumn();if($found)$linkedUserId=(int)$found;}
        $verification=bin2hex(random_bytes(32)); $voteProof=bin2hex(random_bytes(32)); $unsubscribe=bin2hex(random_bytes(32));
        $instant=(bool)$user;
        $status=$instant?'confirmed':'pending';
        $confirmedAt=$instant?gmdate('Y-m-d H:i:s'):null;
        $accountIdentity=$linkedUserId?hash('sha256','account:'.(string)$linkedUserId):null;
        $q=$pdo->prepare("INSERT INTO leonida_plus_waitlist (email,email_normalized,account_user_id,identity_hash,consent_at,consent_version,verification_hash,vote_hash,unsubscribe_hash,status,confirmed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE email=VALUES(email),account_user_id=COALESCE(VALUES(account_user_id),account_user_id),identity_hash=identity_hash,consent_at=VALUES(consent_at),consent_version=VALUES(consent_version),verification_hash=VALUES(verification_hash),vote_hash=VALUES(vote_hash),unsubscribe_hash=VALUES(unsubscribe_hash),status=VALUES(status),confirmed_at=VALUES(confirmed_at),unsubscribed_at=NULL");
        $q->execute([$email,$email,$linkedUserId,$accountIdentity,gmdate('Y-m-d H:i:s'),'leonida-plus-v1',$instant?null:hash('sha256',$verification),hash('sha256',$voteProof),hash('sha256',$unsubscribe),$status,$confirmedAt]);
        if(!$accountIdentity){$lookup=$pdo->prepare('SELECT id FROM leonida_plus_waitlist WHERE email_normalized=?');$lookup->execute([$email]);$waitlistId=(int)$lookup->fetchColumn();$identity=hash('sha256','email:'.(string)$waitlistId);$saveIdentity=$pdo->prepare('UPDATE leonida_plus_waitlist SET identity_hash=? WHERE id=?');$saveIdentity->execute([$identity,$waitlistId]);}
        if($instant) respond(202,['ok'=>true,'data'=>['confirmed'=>true,'voteProof'=>$voteProof,'message'=>'Je bent aangemeld. Bedankt!']]);
        $url=SB_ALLOWED_ORIGIN.'/#/premium?lp-confirm='.rawurlencode($verification);
        $unsubscribeUrl=SB_ALLOWED_ORIGIN.'/api/v1/leonida-plus/unsubscribe?token='.rawurlencode($unsubscribe);
        $eraseUrl=SB_ALLOWED_ORIGIN.'/api/v1/leonida-plus/erase?token='.rawurlencode($unsubscribe);
        $body="Bedankt voor je interesse in Leonida+. Bevestig je e-mailadres via deze link:\n".$url."\n\nAfmelden met één klik:\n".$unsubscribeUrl."\n\nEen verwijderverzoek indienen:\n".$eraseUrl;
        if(!sendSmtpEmail($email,'Bevestig je Leonida+ aanmelding',$body,$config)) fail(503,'MAIL_UNAVAILABLE','De bevestigingsmail kon niet worden verzonden. Probeer het later opnieuw.');
        respond(202,['ok'=>true,'data'=>['message'=>'Controleer je e-mail om je aanmelding te bevestigen.']]);
    }
    if($method==='POST' && $path==='/api/v1/leonida-plus/confirm') {
        requireCsrf(); $data=requestJson(); $token=(string)($data['token']??'');
        if(!preg_match('/^[a-f0-9]{64}$/',$token)) fail(400,'INVALID_CONFIRMATION','Deze bevestigingslink is ongeldig.');
        $q=$pdo->prepare("SELECT id,email,account_user_id,vote_hash FROM leonida_plus_waitlist WHERE verification_hash=? AND status='pending' LIMIT 1");
        $q->execute([hash('sha256',$token)]); $row=$q->fetch();
        if(!$row) fail(410,'CONFIRMATION_EXPIRED','Deze link is al gebruikt of niet meer geldig.');
        $u=$pdo->prepare("UPDATE leonida_plus_waitlist SET status='confirmed',confirmed_at=UTC_TIMESTAMP(),verification_hash=NULL WHERE id=? AND status='pending'");
        $u->execute([(int)$row['id']]);
        $proof=bin2hex(random_bytes(32));
        $v=$pdo->prepare('UPDATE leonida_plus_waitlist SET vote_hash=? WHERE id=?'); $v->execute([hash('sha256',$proof),(int)$row['id']]);
        respond(200,['ok'=>true,'data'=>['confirmed'=>true,'voteProof'=>$proof,'message'=>'Je e-mailadres is bevestigd. Bedankt!']]);
    }
    if($method==='GET' && $path==='/api/v1/leonida-plus/unsubscribe') {
        $token=(string)($_GET['token']??'');
        if(!preg_match('/^[a-f0-9]{64}$/',$token)) fail(400,'INVALID_UNSUBSCRIBE','Deze afmeldlink is ongeldig.');
        $q=$pdo->prepare("UPDATE leonida_plus_waitlist SET status='unsubscribed',unsubscribed_at=UTC_TIMESTAMP(),verification_hash=NULL,vote_hash=NULL WHERE unsubscribe_hash=? AND status IN ('pending','confirmed')");
        $q->execute([hash('sha256',$token)]);
        respond(200,['ok'=>true,'data'=>['unsubscribed'=>true,'message'=>'Je bent afgemeld.']]);
    }
    if($method==='POST' && $path==='/api/v1/leonida-plus/votes') {
        requireCsrf(); $data=requestJson(); $identity=leonidaPlusIdentity($pdo,$data);
        $choices=$data['choices']??null;
        if(!leonidaPlusValidVotes($choices)) fail(400,'INVALID_VOTES','Kies precies drie verschillende functies.');
        leonidaPlusRate($pdo,hash('sha256','ip:'.(string)($_SERVER['REMOTE_ADDR']??'unknown')),'vote_ip',8,3600);
        leonidaPlusRate($pdo,$identity,'votes',4,3600);
        $existing=$pdo->prepare('SELECT COUNT(*) FROM leonida_plus_votes WHERE identity_hash=?'); $existing->execute([$identity]);
        if((int)$existing->fetchColumn()>0) fail(409,'VOTES_ALREADY_CAST','Je stemmen zijn al geregistreerd. Je kunt één keer stemmen.');
        $pdo->beginTransaction();
        try {
            $i=$pdo->prepare('INSERT INTO leonida_plus_votes (identity_hash,feature_key) VALUES (?,?)');
            foreach($choices as $choice) $i->execute([$identity,$choice]);
            $pdo->commit();
        } catch(PDOException $e) {
            if($pdo->inTransaction()) $pdo->rollBack();
            if((string)$e->getCode()==='23000') fail(409,'VOTES_ALREADY_CAST','Je stemmen zijn al geregistreerd. Je kunt één keer stemmen.');
            throw $e;
        } catch(Throwable $e) {
            if($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
        respond(201,['ok'=>true,'data'=>['saved'=>true]]);
    }
    if($method==='POST' && $path==='/api/v1/leonida-plus/poll') {
        requireCsrf(); $data=requestJson(); $identity=leonidaPlusIdentity($pdo,$data);
        $price=$data['priceBand']??null;
        if(!leonidaPlusValidPoll($price,$data['foundersInterest']??null)) fail(400,'INVALID_POLL','Vul beide peilingvragen in.');
        leonidaPlusRate($pdo,hash('sha256','ip:'.(string)($_SERVER['REMOTE_ADDR']??'unknown')),'poll_ip',12,3600);
        leonidaPlusRate($pdo,$identity,'poll',2,3600);
        try{$q=$pdo->prepare('INSERT INTO leonida_plus_poll (identity_hash,price_band,founders_interest) VALUES (?,?,?)');$q->execute([$identity,$price,(int)(bool)$data['foundersInterest']]);}
        catch(PDOException $e){if((string)$e->getCode()==='23000')fail(409,'POLL_ALREADY_ANSWERED','Je hebt deze peiling al ingevuld.');throw $e;}
        respond(201,['ok'=>true,'data'=>['saved'=>true]]);
    }
    if($method==='POST' && $path==='/api/v1/leonida-plus/analytics') {
        requireCsrf(); $data=requestJson();
        if(!leonidaPlusEnabled($config) && ($data['consent']??null)!==false) fail(404,'LEONIDA_PLUS_DISABLED','Leonida+ is nog niet ingeschakeld.');
        $rawId=(string)($data['consentId']??'');
        if(!preg_match('/^[A-Za-z0-9-]{20,64}$/',$rawId)) fail(400,'INVALID_ANALYTICS_CONSENT','Ververs de pagina en geef opnieuw toestemming.');
        $consentHash=hash('sha256',$rawId); $identity=hash('sha256','analytics:'.$rawId);
        if(($data['consent']??false)!==true) {
            $revoke=$pdo->prepare('UPDATE leonida_plus_analytics_consents SET revoked_at=UTC_TIMESTAMP() WHERE consent_hash=?');
            $revoke->execute([$consentHash]);
            respond(200,['ok'=>true,'data'=>['revoked'=>true]]);
        }
        leonidaPlusRate($pdo,hash('sha256','ip:'.(string)($_SERVER['REMOTE_ADDR']??'unknown')),'analytics_ip',120,3600);
        $grant=$pdo->prepare('INSERT INTO leonida_plus_analytics_consents (consent_hash,identity_hash,consent_at,revoked_at) VALUES (?,?,UTC_TIMESTAMP(),NULL) ON DUPLICATE KEY UPDATE revoked_at=NULL');
        $grant->execute([$consentHash,$identity]);
        $event=(string)($data['event']??'');
        if(!leonidaPlusAllowedEvent($event)) fail(400,'INVALID_ANALYTICS_EVENT','Deze meting is niet toegestaan.');
        leonidaPlusRate($pdo,$identity,'analytics',60,3600);
        leonidaPlusEvent($pdo,$event,$identity);
        respond(202,['ok'=>true,'data'=>['recorded'=>true]]);
    }
    if($method==='GET' && $path==='/api/v1/leonida-plus/admin') {
        $user=requireUser($pdo); requireOwner($user,$config);
        $weekly=$pdo->query("SELECT DATE_FORMAT(created_at,'%x-W%v') AS week,COUNT(*) AS signups FROM leonida_plus_waitlist WHERE status='confirmed' GROUP BY week ORDER BY week DESC LIMIT 26")->fetchAll();
        $votes=$pdo->query('SELECT feature_key,COUNT(*) AS total FROM leonida_plus_votes GROUP BY feature_key')->fetchAll();
        $prices=$pdo->query('SELECT price_band,COUNT(*) AS total FROM leonida_plus_poll GROUP BY price_band')->fetchAll();
        $poll=$pdo->query('SELECT COUNT(*) AS responses,SUM(founders_interest=1) AS founders FROM leonida_plus_poll')->fetch();
        $waitlist=$pdo->query("SELECT id,email,status,created_at FROM leonida_plus_waitlist WHERE status IN ('pending','confirmed') ORDER BY created_at DESC LIMIT 500")->fetchAll();
        if(($_GET['format']??'')==='csv') {
            header('Content-Type: text/csv; charset=utf-8'); header('Content-Disposition: attachment; filename="leonida-plus-overzicht.csv"');
            $out=fopen('php://output','w'); fputcsv($out,['week','bevestigde aanmeldingen']); foreach($weekly as $row)fputcsv($out,$row); fputcsv($out,[]); fputcsv($out,['functie','stemmen']); foreach($votes as $row)fputcsv($out,$row); fputcsv($out,[]); fputcsv($out,['prijs','antwoorden']); foreach($prices as $row)fputcsv($out,$row); fputcsv($out,[]); fputcsv($out,['aanmelding_id','e-mailadres','status','aangemaakt_op']); foreach($waitlist as $row)fputcsv($out,$row); fclose($out); exit;
        }
        respond(200,['ok'=>true,'data'=>['weekly'=>$weekly,'votes'=>$votes,'prices'=>$prices,'poll'=>$poll,'waitlist'=>$waitlist]]);
    }
    if($method==='DELETE' && preg_match('#^/api/v1/leonida-plus/admin/waitlist/(\d+)$#',$path,$m)) {
        requireCsrf(); $user=requireUser($pdo); requireOwner($user,$config);
        $lookup=$pdo->prepare('SELECT id,account_user_id,identity_hash FROM leonida_plus_waitlist WHERE id=?');$lookup->execute([(int)$m[1]]);$row=$lookup->fetch();
        if(!$row) fail(404,'WAITLIST_NOT_FOUND','Deze aanmelding bestaat niet meer.');
        $identity=(string)($row['identity_hash'] ?? '');
        if(!preg_match('/^[a-f0-9]{64}$/',$identity)) $identity=$row['account_user_id'] ? hash('sha256','account:'.(string)$row['account_user_id']) : hash('sha256','email:'.(string)$row['id']);
        $pdo->beginTransaction();
        try {
            $d=$pdo->prepare('DELETE FROM leonida_plus_votes WHERE identity_hash=?');$d->execute([$identity]);
            $d=$pdo->prepare('DELETE FROM leonida_plus_poll WHERE identity_hash=?');$d->execute([$identity]);
            $d=$pdo->prepare('DELETE FROM leonida_plus_waitlist WHERE id=?');$d->execute([(int)$m[1]]);
            $pdo->commit();
        } catch(Throwable $e) { if($pdo->inTransaction())$pdo->rollBack(); throw $e; }
        respond(200,['ok'=>true,'data'=>['deleted'=>true]]);
    }
    if($method==='GET' && $path==='/api/v1/leonida-plus/erase') {
        $token=(string)($_GET['token']??'');
        if(!preg_match('/^[a-f0-9]{64}$/',$token)) fail(400,'INVALID_ERASURE','Deze link is ongeldig.');
        $q=$pdo->prepare('SELECT id,account_user_id,identity_hash FROM leonida_plus_waitlist WHERE unsubscribe_hash=? LIMIT 1');
        $q->execute([hash('sha256',$token)]); $row=$q->fetch();
        if(!$row) fail(404,'ERASURE_NOT_FOUND','Er is geen aanmelding gevonden bij deze link.');
        $identity=(string)($row['identity_hash'] ?? '');
        if(!preg_match('/^[a-f0-9]{64}$/',$identity)) $identity=$row['account_user_id'] ? hash('sha256','account:'.(string)$row['account_user_id']) : hash('sha256','email:'.(string)$row['id']);
        $pdo->beginTransaction();
        try {
            $d=$pdo->prepare('DELETE FROM leonida_plus_votes WHERE identity_hash=?'); $d->execute([$identity]);
            $d=$pdo->prepare('DELETE FROM leonida_plus_poll WHERE identity_hash=?'); $d->execute([$identity]);
            $newUnsubscribe=hash('sha256',random_bytes(32));
            $d=$pdo->prepare("UPDATE leonida_plus_waitlist SET status='erasure_requested',email=CONCAT('verwijderverzoek+',id,'@invalid.local'),email_normalized=CONCAT('erasure-',id,'@invalid.local'),verification_hash=NULL,vote_hash=NULL,identity_hash=NULL,account_user_id=NULL,unsubscribe_hash=? WHERE id=?");
            $d->execute([$newUnsubscribe,(int)$row['id']]); $pdo->commit();
        } catch(Throwable $e) { if($pdo->inTransaction())$pdo->rollBack(); throw $e; }
        respond(200,['ok'=>true,'data'=>['requested'=>true,'message'=>'Je verwijderverzoek is verwerkt.']]);
    }
}
