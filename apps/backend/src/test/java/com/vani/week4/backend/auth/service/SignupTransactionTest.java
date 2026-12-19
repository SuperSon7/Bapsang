package com.vani.week4.backend.auth.service;

import com.vani.week4.backend.auth.dto.request.SignUpRequest;
import com.vani.week4.backend.auth.entity.ProviderType;
import com.vani.week4.backend.auth.repository.AuthRepository;
import com.vani.week4.backend.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:signup-transaction;MODE=MySQL")
class SignupTransactionTest {
    @Autowired AuthService service;
    @Autowired UserRepository users;
    @Autowired AuthRepository accounts;
    @Autowired PasswordEncoder passwords;

    @Test
    void signupCommitsLinkedUserAndLocalAccountWithEncodedPassword() {
        var request = signupRequest("new@example.invalid", "newuser", "profile/new");
        String id = service.signUp(request).userId();

        assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
        var user = users.findById(id).orElseThrow();
        var account = accounts.findByEmail(request.email()).orElseThrow();
        assertThat(user.getNickname()).isEqualTo(request.nickname());
        assertThat(user.getProfileImageKey()).isEqualTo(request.profileImageKey());
        assertThat(user.isActive()).isTrue();
        assertThat(account.getId()).isEqualTo(id);
        assertThat(account.getUser().getId()).isEqualTo(id);
        assertThat(account.getProvider()).isEqualTo(ProviderType.LOCAL);
        assertThat(request.password().equals(account.getPasswordHash())).isFalse();
        assertThat(passwords.matches(request.password(), account.getPasswordHash())).isTrue();
    }

    @Test
    void duplicateAuthEmailRollsBackTheNewUserAndKeepsTheOriginalAccount() {
        String email = "existing@example.invalid";
        String originalId = service.signUp(signupRequest(email, "original", null)).userId();
        long userCount = users.count();
        long accountCount = accounts.count();

        assertThatThrownBy(() -> service.signUp(signupRequest(email, "attempt", null)))
                .isInstanceOf(DataIntegrityViolationException.class);

        assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
        assertThat(users.count()).isEqualTo(userCount);
        assertThat(accounts.count()).isEqualTo(accountCount);
        assertThat(users.existsByNickname("attempt")).isFalse();
        assertThat(accounts.findByEmail(email).orElseThrow().getUser().getId()).isEqualTo(originalId);
    }

    private SignUpRequest signupRequest(String email, String nickname, String key) {
        String password = UUID.randomUUID().toString().substring(0, 12) + "a1!";
        return new SignUpRequest(email, password, nickname, key);
    }
}
