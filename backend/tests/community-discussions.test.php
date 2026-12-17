<?php
declare(strict_types=1);

require __DIR__ . '/../lib/CommunityDiscussions.php';

$checks=0;
function expectDiscussion(bool $condition,string $message):void{
    global $checks;$checks++;
    if(!$condition){fwrite(STDERR,"FAIL: {$message}\n");exit(1);}
}

$clean=communityDiscussionCleanPost([
    'category'=>'question',
    'title'=>'  Waar vind ik deze locatie?  ',
    'body'=>'  Heeft iemand een tip voor deze plek?  ',
    'linkUrl'=>'https://example.com/my-reference'
]);
expectDiscussion($clean['category']==='question','valid category is retained');
expectDiscussion($clean['title']==='Waar vind ik deze locatie?','title is trimmed');
expectDiscussion($clean['body']==='Heeft iemand een tip voor deze plek?','body is trimmed');
expectDiscussion($clean['link_url']==='https://example.com/my-reference','HTTPS reference link is retained');

$emptyBody=false;
try{communityDiscussionCleanPost(['title'=>'Lege post','body'=>'   ']);}catch(InvalidArgumentException $e){$emptyBody=true;}
expectDiscussion($emptyBody,'empty posts are rejected');

$longTitle=false;
try{communityDiscussionCleanPost(['title'=>str_repeat('x',101),'body'=>'Tekst']);}catch(InvalidArgumentException $e){$longTitle=true;}
expectDiscussion($longTitle,'titles above 100 characters are rejected');

$longBody=false;
try{communityDiscussionCleanPost(['title'=>'Titel','body'=>str_repeat('x',2001)]);}catch(InvalidArgumentException $e){$longBody=true;}
expectDiscussion($longBody,'posts above 2,000 characters are rejected');

$badCategory=false;
try{communityDiscussionCleanPost(['category'=>'admin','title'=>'Titel','body'=>'Tekst']);}catch(InvalidArgumentException $e){$badCategory=true;}
expectDiscussion($badCategory,'unrecognized categories are rejected');

foreach(['http://example.com','javascript:alert(1)','https://localhost/private','https://127.0.0.1/admin','https://user:pass@example.com/'] as $url){
    $rejected=false;
    try{communityDiscussionCleanPost(['title'=>'Link','body'=>'Tekst','linkUrl'=>$url]);}catch(InvalidArgumentException $e){$rejected=true;}
    expectDiscussion($rejected,'unsafe or non-HTTPS reference links are rejected: '.$url);
}

$comment=communityDiscussionCleanComment(['body'=>'  Goede tip, bedankt!  ','parentCommentId'=>'12']);
expectDiscussion($comment['body']==='Goede tip, bedankt!','comment body is trimmed');
expectDiscussion($comment['parent_comment_id']===12,'valid reply parent is parsed');

$emptyComment=false;
try{communityDiscussionCleanComment(['body'=>'  ']);}catch(InvalidArgumentException $e){$emptyComment=true;}
expectDiscussion($emptyComment,'empty comments are rejected');

$badParent=false;
try{communityDiscussionCleanComment(['body'=>'Antwoord','parentCommentId'=>'abc']);}catch(InvalidArgumentException $e){$badParent=true;}
expectDiscussion($badParent,'invalid reply parent IDs are rejected');

$badReaction=false;
try{communityDiscussionSetReaction(new PDO('sqlite::memory:'),1,1,'angry');}catch(InvalidArgumentException $e){$badReaction=true;}catch(Throwable $e){}
expectDiscussion($badReaction,'reaction types are restricted to the allowlist');

echo "Community discussion validation passed: {$checks} checks.\n";
