package com.vani.week4.backend.post.service;

import com.github.f4b6a3.ulid.UlidCreator;
import com.vani.week4.backend.global.ErrorCode;
import com.vani.week4.backend.global.exception.PostNotFoundException;
import com.vani.week4.backend.global.exception.UnauthorizedException;
import com.vani.week4.backend.infra.S3.S3Service;
import com.vani.week4.backend.interaction.repository.LikeRepository;
import com.vani.week4.backend.interaction.service.LikeService;
import com.vani.week4.backend.post.dto.request.PostCreateRequest;
import com.vani.week4.backend.post.dto.request.PostUpdateRequest;
import com.vani.week4.backend.post.dto.response.PostDetailResponse;
import com.vani.week4.backend.post.dto.response.PostSummaryResponse;
import com.vani.week4.backend.global.dto.SliceResponse;
import com.vani.week4.backend.post.entity.Post;
import com.vani.week4.backend.post.entity.PostStatus;
import com.vani.week4.backend.post.entity.PostContent;
import com.vani.week4.backend.post.repository.PostFeedRow;
import com.vani.week4.backend.post.repository.PostRepository;
import com.vani.week4.backend.global.ImageAudience;
import com.vani.week4.backend.user.entity.User;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * @author vani
 * @since 10/14/25
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PostService {
    private final PostRepository postRepository;
    private final LikeRepository likeRepository;
    private final LikeService likeService;
    private final S3Service s3Service;

    /**
     * 게시글 목록 커서 페이징을 위한 메서드, 생성일자와 Id 기준으로 내림차순
     * @param cursorId : 커서 페이징을 위한 postId
     * @param cursorCreatedAt : 커서 페이징을 위한 생성일자
     * @param size : 요청을 통해 가져올 게시글 수
     * */
    @Transactional(readOnly = true, isolation = Isolation.READ_COMMITTED)
    public SliceResponse<PostSummaryResponse> getPosts(
            String cursorId,
            LocalDateTime cursorCreatedAt,
            int size
    ) {
        return getPosts(cursorId, cursorCreatedAt, size, ImageAudience.GUEST);
    }

    @Transactional(readOnly = true, isolation = Isolation.READ_COMMITTED)
    public SliceResponse<PostSummaryResponse> getPosts(
            String cursorId, LocalDateTime cursorCreatedAt, int size, ImageAudience audience) {
        // 정렬된 post들 가져오기
        Pageable pageable = PageRequest.of(0, size);
        Slice<PostFeedRow> posts = postRepository.findByCursor(cursorId, cursorCreatedAt, pageable);

        return convertToSliceResponse(posts, audience);
    }

    private Map<String, Integer> feedLikeCounts(List<PostFeedRow> posts) {
        var cached = likeService.getLikeCounts(posts.stream().map(PostFeedRow::getId).toList());
        var missing = posts.stream()
                .filter(post -> post.getLikeCount() == null && !cached.containsKey(post.getId()))
                .map(PostFeedRow::getId)
                .toList();
        if (missing.isEmpty()) return cached;

        // 장애 시 재집계는 응답에만 사용한다. 관계가 없는 글은 GROUP BY 결과에 없다.
        var counts = new HashMap<>(cached);
        missing.forEach(id -> counts.put(id, 0));
        likeRepository.countByPostIds(missing)
                .forEach(row -> counts.put(row.getPostId(), Math.toIntExact(row.getTotal())));
        return counts;
    }

    /**
     * 응답 형태로 변환하는 메서드
     * */
    private SliceResponse<PostSummaryResponse> convertToSliceResponse(Slice<PostFeedRow> posts, ImageAudience audience) {
        if (posts.isEmpty()) return new SliceResponse<>(List.of(), null, false);
        var counts = feedLikeCounts(posts.getContent());
        List<PostSummaryResponse> items = posts.getContent().stream()
                .map(post -> toPostSummaryResponse(post, audience, counts.getOrDefault(post.getId(), post.getLikeCount())))
                .toList();

        SliceResponse.Cursor nextCursor = createNewNextCursor(posts);

        return new SliceResponse<>(items, nextCursor, posts.hasNext());
    }

    /**
     * 다음 커서 생성하는 메서드
     * */
    private SliceResponse.Cursor createNewNextCursor(Slice<PostFeedRow> posts) {
        if (!posts.hasNext() || posts.getContent().isEmpty()) {
            return null;
        }
        PostFeedRow lastPost = posts.getContent().getLast();
        return new SliceResponse.Cursor(
                lastPost.getId(),
                lastPost.getCreatedAt()
        );
    }

    /**
     * 응답 DTO로 변환하는 메서드
     * */
    private PostSummaryResponse toPostSummaryResponse(PostFeedRow post, ImageAudience audience, int likeCount) {
        String postId = post.getId();

        String profileImageKey = audience.profileKey(post.getProfileImageKey());
        String authorImageUrl = null;

        if (profileImageKey != null && !profileImageKey.isBlank()) {
            authorImageUrl = s3Service.createPresignedGetUrl(profileImageKey);
        }

        return new PostSummaryResponse(
                postId,
                post.getTitle(),
                post.getCreatedAt(),
                new PostSummaryResponse.Author(
                        post.getNickname(),
                        authorImageUrl
                ),
                new PostSummaryResponse.Stats(
                        likeCount,
                        post.getCommentCount(),
                        post.getViewCount()
                )
        );
    }

    /**
     * 게시글 id를 이용하여 게시글 상세 정보를 불러 오는 메서드
     * @param postId : 게시글 아이디
     * */
    @Transactional
    public PostDetailResponse getPostDetail(String postId, User currentUser) {
        Post post = postRepository.findById(postId)
                .filter(found -> found.getPostStatus() == PostStatus.ACTIVE)
                .orElseThrow(() -> new PostNotFoundException(ErrorCode.RESOURCE_NOT_FOUND));
        //TODO Count 로직 개선 필요
        ImageAudience audience = currentUser == null ? ImageAudience.GUEST : ImageAudience.MEMBER;
        String imageKey = audience.postKey(post.getPostContent().getPostImageKey());
        String imageUrl = null;

        if (imageKey != null && !imageKey.isEmpty()) {
            imageUrl = s3Service.createPresignedGetUrl(imageKey);
        }

        post.incrementViewCount();
        boolean isLiked = currentUser != null
                && likeRepository.existsByUserIdAndPostId(currentUser.getId(), postId);
        return toPostDetailResponse(post, imageUrl, isLiked, audience);
    }

    /**
     * 게시글을 생성하는 메서드
     * @param user : 토큰의 주체, 사용자
     * @param request : dto
     * */
    @Transactional
    public PostDetailResponse createPost(User user, PostCreateRequest request){

        Post post = Post.builder()
                .id(UlidCreator.getUlid().toString())
                .user(user)
                .title(request.title())
                .build();

        PostContent postContent = PostContent.builder()
                .post(post)
                .content(HtmlUtils.htmlEscape(request.content()))
                .postImageKey(request.postImageKey())
                .build();

        post.setPostContent(postContent);

        postRepository.save(post);

        if (request.postImageKey() != null) {
            log.warn("이미지키 없음. [{}] ", request.postImageKey());

            String  imageUrl = s3Service.createPresignedGetUrl(request.postImageKey());
            return toPostDetailResponse(post, imageUrl, false);
        } else {
            return toPostDetailResponse(post, null, false);
        }
    }

    /**
     * 게시글을 수정하는 메서드
     * @param user : 토큰의 주체, 사용자
     * @param postId : 수정하려는 게시글 아이디
     * @param request : dto
     * */
    @Transactional
    public PostDetailResponse updatePost(User user, String postId, PostUpdateRequest request) {
        // 게시글 조회
        Post post = postRepository.findByIdWithContent(postId)
                .orElseThrow(() -> new PostNotFoundException(ErrorCode.RESOURCE_NOT_FOUND));

        // 권한 확인
        if (!post.getUser().getId().equals(user.getId())) {
            throw new UnauthorizedException(ErrorCode.UNAUTHORIZED);
        }

        // 제목 수정 (null이 아닐 때만)
        if (request.title() != null) {
            post.updateTitle(request.title());
        }

        // 내용 수정 (null이 아닐 때만)
        PostContent postContent = post.getPostContent();
        if (request.content() != null) {
            postContent.updateContent(HtmlUtils.htmlEscape(request.content()));
        }
        if (request.postImageKey() != null) {
            postContent.updatePostImageKey(request.postImageKey());
        }

        post.updateModifiedDate();
        Boolean isLiked = likeRepository.existsByUserIdAndPostId(user.getId(), postId);
        String postImageUrl = s3Service.createPresignedGetUrl(post.getPostContent().getPostImageKey());

        return toPostDetailResponse(post, postImageUrl, isLiked);
    }

    private PostDetailResponse toPostDetailResponse(Post post, String postImageUrl, Boolean isLiked) {
        return toPostDetailResponse(post, postImageUrl, isLiked, ImageAudience.MEMBER);
    }

    private PostDetailResponse toPostDetailResponse(
            Post post, String postImageUrl, Boolean isLiked, ImageAudience audience) {
        PostContent content = post.getPostContent();
        User user = post.getUser();

        String profileImageKey = audience.profileKey(user.getProfileImageKey());
        String authorProfileUrl = null;

        if (profileImageKey != null && !profileImageKey.isBlank()) {
            authorProfileUrl = s3Service.createPresignedGetUrl(profileImageKey);
        }

        String postId = post.getId();
        return new PostDetailResponse(
                postId,
                post.getTitle(),
                post.getCreatedAt(),
                post.getUpdatedAt(),
                new PostDetailResponse.ContentDetail(
                        content.getContent(),
                        postImageUrl
                ),
                new PostDetailResponse.Author(
                        user.getNickname(),
                        authorProfileUrl
                ),
                new PostDetailResponse.Stats(
                        likeService.getLikeCount(postId),
                        post.getCommentCount(),
                        post.getViewCount(),
                        isLiked
                )
        );
    }

    /**
     * 게시글을 삭제하는 메서드, 완전 삭제(postContent, like, comment)
     * */
    @Transactional
    public void deletePost(User user, String postId) {
        Post post = postRepository.findByIdWithContent(postId)
                .orElseThrow(() -> new PostNotFoundException(ErrorCode.RESOURCE_NOT_FOUND));

        if (!post.getUser().getId().equals(user.getId())) {
            throw new UnauthorizedException(ErrorCode.UNAUTHORIZED);
        }

        postRepository.delete(post);

    }
}
