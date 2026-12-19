package com.vani.week4.backend.user.service;

import com.vani.week4.backend.auth.dto.request.SignUpRequest;
import com.vani.week4.backend.auth.service.AuthService;
import com.vani.week4.backend.global.ErrorCode;
import com.vani.week4.backend.global.exception.InvalidPasswordException;
import com.vani.week4.backend.user.dto.UserResponse;
import com.vani.week4.backend.user.dto.WithdrawRequest;
import com.vani.week4.backend.user.entity.UserStatus;
import com.vani.week4.backend.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:user-account;MODE=MySQL")
class UserAccountIntegrationTest {
    @Autowired AuthService auth;
    @Autowired UserService members;
    @Autowired UserRepository users;

    @Test
    void memberInfoIncludesTheLinkedEmailWithoutAnImage() {
        var signup = request("reader");
        String id = auth.signUp(signup).userId();

        var info = members.getUserInfo(users.findById(id).orElseThrow());

        assertThat(info).isEqualTo(new UserResponse(signup.nickname(), signup.email(), null));
    }

    @Test
    void matchingPasswordSoftDeletesTheMember() {
        var signup = request("withdraw");
        String id = auth.signUp(signup).userId();

        members.withdrawUser(id, new WithdrawRequest(signup.password()));

        assertThat(users.findById(id).orElseThrow().getUserStatus()).isEqualTo(UserStatus.DELETED);
    }

    @Test
    void wrongPasswordPreservesTheActiveMemberAndConflictError() {
        var signup = request("active");
        String id = auth.signUp(signup).userId();

        var failure = assertThrows(InvalidPasswordException.class,
                () -> members.withdrawUser(id, new WithdrawRequest("incorrect")));

        assertThat(failure.getErrorCode()).isEqualTo(ErrorCode.RESOURCE_CONFLICT);
        assertThat(users.findById(id).orElseThrow().getUserStatus()).isEqualTo(UserStatus.ACTIVE);
    }

    private SignUpRequest request(String nickname) {
        String password = UUID.randomUUID().toString().substring(0, 12) + "a1!";
        return new SignUpRequest(nickname + "@example.invalid", password, nickname, null);
    }
}
