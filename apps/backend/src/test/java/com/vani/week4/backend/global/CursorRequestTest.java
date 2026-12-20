package com.vani.week4.backend.global;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.vani.week4.backend.comment.CommentController;
import com.vani.week4.backend.comment.service.CommentService;
import com.vani.week4.backend.global.dto.SliceResponse;
import com.vani.week4.backend.post.PostController;
import com.vani.week4.backend.post.service.PostService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.LoggerFactory;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class CursorRequestTest {
    private static final String POSTS = "/api/v1/posts";
    private static final String COMMENTS = POSTS + "/p1/comments";
    private static final String TIME = "2025-10-14T12:34:56.123456";
    private static final String ERROR = """
            {"errorCode":"INTERNAL_SERVER_ERROR","message":"서버가 아파요"}
            """;

    private final PostService posts = mock(PostService.class);
    private final CommentService comments = mock(CommentService.class);
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(
                    new PostController(posts), new CommentController(comments))
            .setControllerAdvice(new GlobalExceptionHandler()).build();

    static Stream<Arguments> invalidQueries() {
        return Stream.of(POSTS, COMMENTS).flatMap(path -> Stream.of(
                "cursorId=id", "cursorCreatedAt=" + TIME,
                "cursorId=&cursorCreatedAt=" + TIME, "cursorId=  &cursorCreatedAt=" + TIME,
                "size=0", "size=-1", "size=101", "cursorCreatedAt=",
                "cursorId=id&cursorCreatedAt=invalid", "cursorId=id&cursorCreatedAt=2025-02-30T12:00"
        ).map(query -> Arguments.of(path, query)));
    }

    @ParameterizedTest
    @MethodSource("invalidQueries")
    void rejectsInvalidRequestBeforeService(String path, String query) throws Exception {
        mvc.perform(get(path + "?" + query))
                .andExpect(status().isBadRequest())
                .andExpect(content().json("""
                        {"errorCode":"E400-1","message":"입력값이 유효하지 않습니다."}
                        """, true));
        verifyNoInteractions(posts, comments);
    }

    @ParameterizedTest
    @ValueSource(strings = {POSTS, COMMENTS})
    void preservesFirstPageAndCursorArguments(String path) throws Exception {
        assertPage(path, null, null, 20);
        assertPage(path, "id", LocalDateTime.parse(TIME), 1);
        assertPage(path, "id", LocalDateTime.parse(TIME), 100);
    }

    private void assertPage(String path, String id, LocalDateTime time, int size) throws Exception {
        when(posts.getPosts(id, time, size)).thenReturn(new SliceResponse<>(List.of(), null, false));
        when(comments.getComments("p1", id, time, size)).thenReturn(new SliceResponse<>(List.of(), null, false));
        var request = get(path);
        if (id != null) {
            request.param("cursorId", id).param("cursorCreatedAt", TIME).param("size", Integer.toString(size));
        }
        mvc.perform(request).andExpect(status().isOk())
                .andExpect(content().json("""
                        {"items":[],"nextCursor":null,"hasMore":false}
                        """, true));
        if (POSTS.equals(path)) {
            verify(posts).getPosts(id, time, size);
        } else {
            verify(comments).getComments("p1", id, time, size);
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {POSTS, COMMENTS})
    void preservesNonNumericSizeError(String path) throws Exception {
        mvc.perform(get(path).param("size", "abc"))
                .andExpect(status().isInternalServerError())
                .andExpect(content().json(ERROR, true))
                .andExpect(result -> assertThat(result.getResolvedException())
                        .isInstanceOf(MethodArgumentTypeMismatchException.class));
        verifyNoInteractions(posts, comments);
    }

    @Test
    void preservesCreatePostValidationError() throws Exception {
        mvc.perform(post(POSTS).contentType("application/json").content("{}"))
                .andExpect(status().isInternalServerError())
                .andExpect(content().json(ERROR, true))
                .andExpect(result -> assertThat(result.getResolvedException())
                        .isInstanceOf(MethodArgumentNotValidException.class));
        verifyNoInteractions(posts, comments);
    }

    @Test
    void logsOnlyExceptionTypeAndRouteOnce() throws Exception {
        Logger logger = (Logger) LoggerFactory.getLogger(GlobalExceptionHandler.class);
        var events = new ListAppender<ILoggingEvent>();
        events.start();
        logger.addAppender(events);
        try {
            when(comments.getComments("private-id", null, null, 20))
                    .thenThrow(new IllegalStateException("private-exception"));
            mvc.perform(get(POSTS + "/private-id/comments?token=private-query")
                            .header("Authorization", "Bearer private-header")
                            .cookie(new Cookie("session", "private-cookie")).content("private-body"))
                    .andExpect(status().isInternalServerError())
                    .andExpect(content().json(ERROR, true));
            assertThat(events.list).singleElement().satisfies(event -> {
                assertThat(event.getFormattedMessage())
                        .contains("IllegalStateException", "/api/v1/posts/{postId}/comments")
                        .doesNotContain("private-");
                assertThat(event.getThrowableProxy()).isNull();
            });
        } finally {
            logger.detachAppender(events);
            events.stop();
        }
    }
}
