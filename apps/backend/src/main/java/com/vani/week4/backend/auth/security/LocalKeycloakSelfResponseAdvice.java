package com.vani.week4.backend.auth.security;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.vani.week4.backend.user.UserController;
import com.vani.week4.backend.user.dto.UserResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

@RestControllerAdvice(assignableTypes = UserController.class)
@Profile("local & !prod")
@ConditionalOnProperty(name = "bapsang.auth.keycloak.enabled", havingValue = "true")
public class LocalKeycloakSelfResponseAdvice implements ResponseBodyAdvice<Object> {
    @Override
    public boolean supports(MethodParameter method, Class<? extends HttpMessageConverter<?>> converter) {
        return method.getMethod() != null && method.getMethod().getName().equals("getCurrentUser");
    }

    @Override
    public Object beforeBodyWrite(Object body, MethodParameter method, MediaType mediaType,
            Class<? extends HttpMessageConverter<?>> converter, ServerHttpRequest request, ServerHttpResponse response) {
        String id = (String) ((ServletServerHttpRequest) request).getServletRequest().getAttribute("authenticatedUserId");
        return new SelfResponse(id, (UserResponse) body);
    }

    record SelfResponse(String id, @JsonUnwrapped UserResponse profile) {}
}
