package com.bapsang.backend.support.fixture;

import com.bapsang.backend.user.entity.User;

public class UserFixture {
    private UserFixture() {}

    public static User user() {
        return User.createUser("user-1","바닐라",null);
    }

    public static User user(String id, String nickname) {
        return User.createUser(id,nickname,null);
    }
}
