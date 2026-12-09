package com.vani.week4.backend.auth.security;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jose.JWSObject;
import com.nimbusds.jose.Payload;
import com.nimbusds.jose.util.JSONObjectUtils;
import com.sun.net.httpserver.HttpServer;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

/** Fresh RSA key and loopback JWKS; no external realm, credentials, or persisted tokens. */
public final class KeycloakJwtFixture implements AutoCloseable {
    public static final String SUBJECT_A = "00000000-0000-4000-8000-000000000025";
    public static final String SUBJECT_B = "00000000-0000-4000-8000-000000000026";
    private final RSAKey key;
    private final HttpServer server;
    public final String issuer;

    public KeycloakJwtFixture() throws Exception {
        key = new RSAKeyGenerator(2048).keyID("test-key").generate();
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        issuer = "http://127.0.0.1:" + server.getAddress().getPort() + "/realms/bapsang-local";
        server.createContext("/realms/bapsang-local/protocol/openid-connect/certs", exchange -> {
            byte[] body = new JWKSet(key.toPublicJWK()).toString().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
    }

    public String token(Map<String, Object> overrides) throws Exception {
        Map<String, Object> claims = new HashMap<>(Map.of("iss", issuer, "sub", SUBJECT_A,
                "aud", "bapsang-api", "exp", Instant.now().plusSeconds(120).getEpochSecond(),
                "iat", Instant.now().minusSeconds(300).getEpochSecond(), "typ", "Bearer",
                "email", "a@example.invalid", "realm_access", Map.of("roles", new String[]{"ADMIN"})));
        overrides.forEach((name, value) -> { if (value == null) claims.remove(name); else claims.put(name, value); });
        var signed = new JWSObject(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(),
                new Payload(JSONObjectUtils.toJSONString(claims)));
        signed.sign(new RSASSASigner(key));
        return signed.serialize();
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
