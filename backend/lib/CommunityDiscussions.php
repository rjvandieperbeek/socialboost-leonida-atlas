<?php
declare(strict_types=1);

/**
 * SocialBoost community discussions.
 *
 * Text-first by design: posts may include one HTTPS reference link, but this
 * module never accepts raw HTML or direct file uploads. Render user content
 * with textContent/escaped text, never innerHTML.
 */

function communityDiscussionCleanPost(array $data): array {
    $categories = ['discussion','question','tip','discovery','achievement','screenshot'];
    $category = (string)($data['category'] ?? 'discussion');
    $title = trim((string)($data['title'] ?? ''));
    $body = trim((string)($data['body'] ?? ''));
    $linkUrl = trim((string)($data['linkUrl'] ?? ''));

    if (!in_array($category, $categories, true)) {
        throw new InvalidArgumentException('Kies een geldige communitycategorie.');
    }
    if ($title === '' || mb_strlen($title, 'UTF-8') > 100) {
        throw new InvalidArgumentException('Geef een titel op van maximaal 100 tekens.');
    }
    if ($body === '' || mb_strlen($body, 'UTF-8') > 2000) {
        throw new InvalidArgumentException('Je bericht moet tekst bevatten en mag maximaal 2.000 tekens lang zijn.');
    }
    if (str_contains($body, "\0") || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', $body)) {
        throw new InvalidArgumentException('Je bericht bevat ongeldige tekens.');
    }
    if ($linkUrl !== '') {
        if (strlen($linkUrl) > 2048 || filter_var($linkUrl, FILTER_VALIDATE_URL) === false) {
            throw new InvalidArgumentException('De gedeelde link is ongeldig.');
        }
        $parts = parse_url($linkUrl);
        $scheme = strtolower((string)($parts['scheme'] ?? ''));
        $host = strtolower(rtrim((string)($parts['host'] ?? ''), '.'));
        if ($scheme !== 'https' || $host === '' || isset($parts['user']) || isset($parts['pass'])
            || $host === 'localhost' || str_ends_with($host, '.local')) {
            throw new InvalidArgumentException('Gebruik een openbare HTTPS-link zonder inloggegevens in de URL.');
        }
        if (filter_var($host, FILTER_VALIDATE_IP) !== false
            && filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
            throw new InvalidArgumentException('Lokale of gereserveerde IP-adressen kunnen niet worden gedeeld.');
        }
    }

    return ['category'=>$category,'title'=>$title,'body'=>$body,'link_url'=>$linkUrl !== '' ? $linkUrl : null];
}

function communityDiscussionCleanComment(array $data): array {
    $body = trim((string)($data['body'] ?? ''));
    if ($body === '' || mb_strlen($body, 'UTF-8') > 1200
        || str_contains($body, "\0")
        || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', $body)) {
        throw new InvalidArgumentException('Je reactie moet tekst bevatten en mag maximaal 1.200 tekens lang zijn.');
    }
    $parentId = null;
    if (isset($data['parentCommentId']) && $data['parentCommentId'] !== '') {
        $parentId = filter_var($data['parentCommentId'], FILTER_VALIDATE_INT);
        if ($parentId === false || $parentId < 1) throw new InvalidArgumentException('De antwoordverwijzing is ongeldig.');
    }
    return ['body'=>$body,'parent_comment_id'=>$parentId];
}

function communityDiscussionCreatePost(PDO $pdo, int $userId, array $post): int {
    $q = $pdo->prepare("INSERT INTO player_community_posts (owner_user_id,category,title,body,link_url,status) VALUES (?,?,?,?,?,'published')");
    $q->execute([$userId,$post['category'],$post['title'],$post['body'],$post['link_url']]);
    return (int)$pdo->lastInsertId();
}

function communityDiscussionListPosts(PDO $pdo, int $viewerId, int $limit = 20, ?string $category = null, int $beforeId = 0): array {
    $limit = max(1,min(30,$limit));
    $allowed = ['discussion','question','tip','discovery','achievement','screenshot'];
    if ($category !== null && !in_array($category,$allowed,true)) {
        throw new InvalidArgumentException('Deze communityfilter bestaat niet.');
    }
    $q = $pdo->prepare("SELECT p.id,p.category,p.title,p.body,p.link_url,p.created_at,(p.owner_user_id=?) AS is_owner,
        CASE WHEN pr.visibility='public' THEN pr.public_slug ELSE NULL END AS public_slug,
        CASE WHEN pr.visibility='public' THEN pr.gamertag ELSE 'Leonida-speler' END AS gamertag,
        CASE WHEN pr.visibility='public' THEN pr.avatar_key ELSE '🎮' END AS avatar,
        (SELECT COUNT(*) FROM player_community_comments c WHERE c.post_id=p.id AND c.status='published') AS comment_count,
        (SELECT COUNT(*) FROM player_community_reactions r WHERE r.post_id=p.id) AS reaction_count,
        (SELECT r.reaction_type FROM player_community_reactions r WHERE r.post_id=p.id AND r.user_id=?) AS my_reaction
      FROM player_community_posts p
      JOIN users u ON u.id=p.owner_user_id AND u.status='active' AND u.email_verified_at IS NOT NULL
      LEFT JOIN player_profiles pr ON pr.user_id=p.owner_user_id
      WHERE p.status='published'
        AND (? IS NULL OR p.category=?)
        AND (?=0 OR p.id<?)
        AND NOT EXISTS (SELECT 1 FROM player_blocks b WHERE (b.blocker_user_id=? AND b.blocked_user_id=p.owner_user_id) OR (b.blocker_user_id=p.owner_user_id AND b.blocked_user_id=?))
      ORDER BY p.id DESC LIMIT ".$limit);
    $q->execute([$viewerId,$viewerId,$category,$category,$beforeId,$beforeId,$viewerId,$viewerId]);
    return $q->fetchAll();
}

function communityDiscussionCreateComment(PDO $pdo, int $userId, int $postId, array $comment): int {
    $post = $pdo->prepare("SELECT id FROM player_community_posts WHERE id=? AND status='published' LIMIT 1");
    $post->execute([$postId]);
    if (!$post->fetchColumn()) throw new DomainException('Dit bericht is niet beschikbaar.');
    $parentId = $comment['parent_comment_id'];
    if ($parentId !== null) {
        $parent = $pdo->prepare("SELECT id FROM player_community_comments WHERE id=? AND post_id=? AND status='published' AND parent_comment_id IS NULL LIMIT 1");
        $parent->execute([$parentId,$postId]);
        if (!$parent->fetchColumn()) throw new DomainException('Je kunt alleen rechtstreeks op een hoofdreactie antwoorden.');
    }
    $insert = $pdo->prepare("INSERT INTO player_community_comments (post_id,owner_user_id,parent_comment_id,body,status) VALUES (?,?,?,?,'published')");
    $insert->execute([$postId,$userId,$parentId,$comment['body']]);
    return (int)$pdo->lastInsertId();
}

function communityDiscussionListComments(PDO $pdo, int $viewerId, int $postId, int $limit = 60): array {
    $limit = max(1,min(100,$limit));
    $q = $pdo->prepare("SELECT c.id,c.post_id,c.parent_comment_id,c.body,c.created_at,
        CASE WHEN pr.visibility='public' THEN pr.public_slug ELSE NULL END AS public_slug,
        CASE WHEN pr.visibility='public' THEN pr.gamertag ELSE 'Leonida-speler' END AS gamertag,
        CASE WHEN pr.visibility='public' THEN pr.avatar_key ELSE '🎮' END AS avatar
      FROM player_community_comments c
      JOIN users u ON u.id=c.owner_user_id AND u.status='active' AND u.email_verified_at IS NOT NULL
      LEFT JOIN player_profiles pr ON pr.user_id=c.owner_user_id
      WHERE c.post_id=? AND c.status='published'
        AND NOT EXISTS (SELECT 1 FROM player_blocks b WHERE (b.blocker_user_id=? AND b.blocked_user_id=c.owner_user_id) OR (b.blocker_user_id=c.owner_user_id AND b.blocked_user_id=?))
      ORDER BY c.id ASC LIMIT ".$limit);
    $q->execute([$postId,$viewerId,$viewerId]);
    return $q->fetchAll();
}

function communityDiscussionSetReaction(PDO $pdo, int $userId, int $postId, string $reaction): void {
    if (!in_array($reaction,['like','love','helpful'],true)) throw new InvalidArgumentException('Kies een geldige reactie.');
    $post = $pdo->prepare("SELECT id FROM player_community_posts WHERE id=? AND status='published' LIMIT 1");
    $post->execute([$postId]);
    if (!$post->fetchColumn()) throw new DomainException('Dit bericht is niet beschikbaar.');
    $q = $pdo->prepare('INSERT INTO player_community_reactions (post_id,user_id,reaction_type) VALUES (?,?,?) ON DUPLICATE KEY UPDATE reaction_type=VALUES(reaction_type)');
    $q->execute([$postId,$userId,$reaction]);
}

function communityDiscussionRemoveReaction(PDO $pdo, int $userId, int $postId): bool {
    $q = $pdo->prepare('DELETE FROM player_community_reactions WHERE post_id=? AND user_id=?');
    $q->execute([$postId,$userId]);
    return $q->rowCount() === 1;
}

function communityDiscussionReport(PDO $pdo, int $reporterId, array $data): int {
    $postId = filter_var($data['postId'] ?? null,FILTER_VALIDATE_INT);
    $commentId = isset($data['commentId']) ? filter_var($data['commentId'],FILTER_VALIDATE_INT) : null;
    $reason = (string)($data['reason'] ?? '');
    $details = trim((string)($data['details'] ?? ''));
    $allowed = ['spam','harassment','inappropriate','personal_information','impersonation','other'];
    if ($postId === false || $postId < 1 || ($commentId !== null && ($commentId === false || $commentId < 1))
        || !in_array($reason,$allowed,true) || mb_strlen($details,'UTF-8') > 500) {
        throw new InvalidArgumentException('Controleer de melding en probeer opnieuw.');
    }
    $post = $pdo->prepare("SELECT id FROM player_community_posts WHERE id=? AND status='published' LIMIT 1");
    $post->execute([$postId]);
    if (!$post->fetchColumn()) throw new DomainException('Dit bericht is niet beschikbaar.');
    if ($commentId !== null) {
        $comment = $pdo->prepare("SELECT id FROM player_community_comments WHERE id=? AND post_id=? AND status='published' LIMIT 1");
        $comment->execute([$commentId,$postId]);
        if (!$comment->fetchColumn()) throw new DomainException('Deze reactie is niet beschikbaar.');
    }
    $q = $pdo->prepare("INSERT INTO player_community_post_reports (reporter_user_id,post_id,comment_id,reason,details,status) VALUES (?,?,?,?,?,'pending')");
    $q->execute([$reporterId,$postId,$commentId,$reason,$details !== '' ? $details : null]);
    return (int)$pdo->lastInsertId();
}

function communityDiscussionModerate(PDO $pdo, int $moderatorId, string $target, int $targetId, string $decision, string $reason): void {
    if (!in_array($decision,['hide','restore','remove'],true) || $reason === '' || mb_strlen($reason,'UTF-8') > 500) {
        throw new InvalidArgumentException('Kies een geldige moderatieactie en geef een reden op.');
    }
    $table = $target === 'post' ? 'player_community_posts' : ($target === 'comment' ? 'player_community_comments' : '');
    if ($table === '' || $targetId < 1) throw new InvalidArgumentException('Dit community-item is ongeldig.');
    $status = $decision === 'restore' ? 'published' : ($decision === 'remove' ? 'removed' : 'hidden');
    $q = $pdo->prepare("UPDATE {$table} SET status=?,moderation_note=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP() WHERE id=?");
    $q->execute([$status,$reason,$moderatorId,$targetId]);
    if ($q->rowCount() < 1) throw new DomainException('Dit community-item bestaat niet meer.');
}
