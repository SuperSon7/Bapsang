package com.vani.week4.backend.user.service;

import com.vani.week4.backend.auth.service.AuthService;
import com.vani.week4.backend.infra.S3.S3Service;
import com.vani.week4.backend.support.UnitTestSupport;
import com.vani.week4.backend.user.dto.UserResponse;
import com.vani.week4.backend.user.entity.User;
import com.vani.week4.backend.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.Spy;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class UserServiceTest extends UnitTestSupport {
    @Mock
    private AuthService authService;
    @Spy
    private S3Service s3Service = new S3Service(mock(S3Presigner.class));
    private UserService userService;

    @BeforeEach
    void setUp() {
        userService = new UserService(mock(UserRepository.class), authService, s3Service);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = "  ")
    void getUserInfo_withoutPhotoReturnsEmailAndSkipsSigning(String key) {
        User user = User.createUser("member-1", "보리밥", key);
        when(authService.getEmailFromUserId(user.getId())).thenReturn("barley@example.test");

        UserResponse response = userService.getUserInfo(user);

        assertThat(response).isEqualTo(new UserResponse("보리밥", "barley@example.test", null));
        verify(authService).getEmailFromUserId(user.getId());
        verify(s3Service, never()).createPresignedGetUrl(nullable(String.class));
    }

    @Test
    void getUserInfo_signsOriginalKeyOnceAndReturnsEmail() {
        String key = " portraits/barley.png ";
        String signedUrl = "https://images.example.test/signed-barley";
        User user = User.createUser("member-1", "보리밥", key);
        when(authService.getEmailFromUserId(user.getId())).thenReturn("barley@example.test");
        doReturn(signedUrl).when(s3Service).createPresignedGetUrl(key);

        UserResponse response = userService.getUserInfo(user);

        assertThat(response).isEqualTo(new UserResponse("보리밥", "barley@example.test", signedUrl));
        verify(authService).getEmailFromUserId(user.getId());
        verify(s3Service).createPresignedGetUrl(key);
        verify(s3Service).createPresignedGetUrl(nullable(String.class));
    }
}
