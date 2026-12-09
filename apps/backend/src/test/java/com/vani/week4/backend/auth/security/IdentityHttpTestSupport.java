package com.vani.week4.backend.auth.security;

import com.github.f4b6a3.ulid.UlidCreator;
import com.vani.week4.backend.auth.entity.Auth;
import com.vani.week4.backend.auth.entity.ProviderType;
import com.vani.week4.backend.auth.repository.AuthRepository;
import com.vani.week4.backend.infra.S3.S3Service;
import com.vani.week4.backend.interaction.service.LikeService;
import com.vani.week4.backend.post.entity.Post;
import com.vani.week4.backend.post.entity.PostContent;
import com.vani.week4.backend.post.repository.PostRepository;
import com.vani.week4.backend.user.entity.User;
import com.vani.week4.backend.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

abstract class IdentityHttpTestSupport {
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired AuthRepository auths;
    @Autowired PostRepository posts;
    @Autowired PasswordEncoder passwords;
    @Autowired JwtTokenProvider legacyTokens;
    @Autowired JdbcTemplate jdbc;
    @MockBean S3Service s3;
    @MockBean LikeService likes;
    User a;
    User b;
    Post own;
    Post other;

    @BeforeEach
    void fixtures() {
        a = users.save(User.createUser(UlidCreator.getUlid().toString(), "local-A", null));
        b = users.save(User.createUser(UlidCreator.getUlid().toString(), "local-B", null));
        auths.save(Auth.ceateAuth(a, a.getId(), "a@example.invalid", ProviderType.LOCAL, passwords.encode("Fixture123!")));
        own = post(a);
        other = post(b);
        users.flush();
    }

    private Post post(User user) {
        var post = Post.builder().id(UlidCreator.getUlid().toString()).user(user).title("before").build();
        post.setPostContent(PostContent.builder().post(post).content("fixture").build());
        return posts.saveAndFlush(post);
    }
}
