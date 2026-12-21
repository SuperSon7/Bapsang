package com.bapsang.backend.global.exception;

import com.bapsang.backend.global.ErrorCode;
import lombok.Getter;

/**
 * @author vani
 * @since 10/13/25
 */
@Getter
public class UserAccessDeniedException extends RuntimeException{

    private final ErrorCode errorCode;

    public UserAccessDeniedException(ErrorCode errorCode) {

        super(errorCode.getMessage());
        this.errorCode = errorCode;
    }
}
