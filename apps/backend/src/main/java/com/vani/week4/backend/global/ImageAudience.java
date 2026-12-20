package com.vani.week4.backend.global;

import java.util.Set;

public enum ImageAudience {
    MEMBER, GUEST;

    // 공개 출처와 형식을 확인한 최종 객체만 용도별로 등록한다. 현재 확인된 키는 없다.
    private static final Set<String> PUBLIC_POSTS = Set.of();
    private static final Set<String> PUBLIC_PROFILES = Set.of();

    public String postKey(String key) {
        return this == MEMBER || (key != null && PUBLIC_POSTS.contains(key)) ? key : null;
    }

    public String profileKey(String key) {
        return this == MEMBER || (key != null && PUBLIC_PROFILES.contains(key)) ? key : null;
    }
}
