const { fixture, listPosts, detail, listComments } = BapsangMock;
const byId = id => document.getElementById(id);
const make = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const dateLabel = timestamp => timestamp.replace('T', ' ').replace(/\.0+$/, '');
let postCursor = null;
let commentCursor = null;
let selectedPostId = null;

function commentItem(comment) {
  const item = make('li', comment.content);
  item.dataset.commentId = comment.commentId;
  item.prepend(make('small', comment.author.nickname + ' · ' + dateLabel(comment.createdAt)));
  if (comment.replies.length) {
    const replies = document.createElement('ul');
    replies.append(...comment.replies.map(commentItem));
    item.append(replies);
  }
  return item;
}

function appendComments() {
  const slice = listComments(selectedPostId, commentCursor);
  byId('comments').append(...slice.items.map(commentItem));
  commentCursor = slice.nextCursor;
  byId('more-comments').hidden = !slice.hasMore;
}

function showPost(id) {
  selectedPostId = id;
  const dto = detail(id);
  byId('detail').hidden = !dto;
  if (!dto) return;
  document.querySelector('#posts [aria-current]')?.removeAttribute('aria-current');
  byId('open-' + id).setAttribute('aria-current', 'true');
  byId('title').textContent = dto.title;
  byId('byline').textContent = dto.author.nickname + ' · ' + dateLabel(dto.createdAt);
  byId('content').textContent = dto.contentDetail.content;
  const image = byId('photo');
  const url = dto.contentDetail.postImageUrl;
  image.hidden = !url;
  byId('no-photo').hidden = Boolean(url);
  if (url) {
    image.alt = dto.title + '의 참고 사진';
    image.src = '../public' + url;
  } else {
    image.removeAttribute('src');
  }
  byId('comment-heading').textContent = '댓글 ' + dto.stats.commentCount + '개';
  byId('no-comments').hidden = dto.stats.commentCount > 0;
  byId('comments').replaceChildren();
  commentCursor = null;
  appendComments();
}

function appendPosts() {
  const slice = listPosts(postCursor, { authorId: byId('author').value, month: byId('month').value });
  for (const post of slice.items) {
    const item = document.createElement('li');
    const button = make('button', post.title);
    button.id = 'open-' + post.postId;
    button.append(make('small', post.author.nickname + ' · ' + dateLabel(post.createdAt)));
    button.addEventListener('click', () => { showPost(post.postId); byId('title').focus(); });
    item.append(button);
    byId('posts').append(item);
  }
  postCursor = slice.nextCursor;
  byId('more-posts').hidden = !slice.hasMore;
  return slice.items;
}

function resetFeed() {
  postCursor = null;
  byId('posts').replaceChildren();
  const items = appendPosts();
  byId('no-posts').hidden = items.length > 0;
  showPost(items[0]?.postId);
}

for (const [id, author] of Object.entries(fixture.authors)) byId('author').add(new Option(id + ' · ' + author.nickname, id));
const months = [...new Set(fixture.posts.map(post => post.createdAt.slice(0, 7)))].sort().reverse();
for (const month of months) byId('month').add(new Option(month, month));
for (const id of ['author', 'month']) byId(id).addEventListener('change', resetFeed);
byId('more-posts').addEventListener('click', appendPosts);
byId('more-comments').addEventListener('click', appendComments);
resetFeed();
