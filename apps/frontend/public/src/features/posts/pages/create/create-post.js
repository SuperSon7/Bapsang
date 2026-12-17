import { creatPost } from '/src/features/posts/api/postApi.js';
import { mountPostEditor } from '../postEditor.js';

mountPostEditor(document.getElementById('post-form'), {
    savePost: ({ title, content }, imageKey) => creatPost(title, content, imageKey),
    afterSave(post) {
        sessionStorage.setItem('tempPost', JSON.stringify(post));
        return `/post/${post.postId}`;
    },
});
