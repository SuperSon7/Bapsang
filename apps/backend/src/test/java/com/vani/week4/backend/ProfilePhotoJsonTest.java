package com.vani.week4.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vani.week4.backend.comment.dto.CommentResponse;
import com.vani.week4.backend.post.dto.response.PostDetailResponse;
import com.vani.week4.backend.post.dto.response.PostSummaryResponse;
import com.vani.week4.backend.user.dto.UserResponse;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

@Tag("unit")
class ProfilePhotoJsonTest {
    @Test
    void postCommentAndUserKeepTheirOwnPhotoFieldNames() {
        ObjectMapper mapper = new ObjectMapper();
        String url = "https://images.example.test/photo";
        JsonNode summaryAuthor = mapper.valueToTree(new PostSummaryResponse.Author("달걀", url));
        JsonNode detailAuthor = mapper.valueToTree(new PostDetailResponse.Author("달걀", url));
        JsonNode commentAuthor = mapper.valueToTree(new CommentResponse.Author("달걀", url));
        JsonNode member = mapper.valueToTree(new UserResponse("달걀", "egg@example.test", url));

        assertThat(summaryAuthor).isEqualTo(mapper.createObjectNode()
                .put("nickname", "달걀").put("authorProfileUrl", url));
        assertThat(detailAuthor).isEqualTo(summaryAuthor);
        assertThat(commentAuthor).isEqualTo(mapper.createObjectNode()
                .put("nickname", "달걀").put("authorProfileImageUrl", url));
        assertThat(member).isEqualTo(mapper.createObjectNode()
                .put("nickname", "달걀").put("email", "egg@example.test").put("presignedProfileImageUrl", url));
    }
}
