package com.vani.week4.backend.interaction.service;

import com.github.f4b6a3.ulid.UlidCreator;
import com.vani.week4.backend.global.config.RedisConfig;
import com.vani.week4.backend.interaction.entity.Like;
import com.vani.week4.backend.interaction.entity.UserPostLikeId;
import com.vani.week4.backend.interaction.repository.LikeRepository;
import com.vani.week4.backend.post.batch.LikeSyncScheduler;
import com.vani.week4.backend.post.entity.Post;
import com.vani.week4.backend.post.repository.PostRepository;
import com.vani.week4.backend.support.fixture.PostFixture;
import com.vani.week4.backend.support.fixture.UserFixture;
import com.vani.week4.backend.user.entity.User;
import com.vani.week4.backend.user.repository.UserRepository;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.concurrent.*;
import javax.sql.DataSource;
import org.aopalliance.intercept.MethodInterceptor;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.aop.framework.Advised;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@Import({RedisConfig.class, LikeCountCache.class, LikeService.class, LikeCountSynchronizer.class,
        LikeCountDelivery.class, LikeSyncScheduler.class})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class LikeRedisIntegrationTest {
    @Autowired UserRepository users;
    @Autowired PostRepository posts;
    @Autowired LikeRepository likes;
    @Autowired LikeService service;
    @Autowired LikeSyncScheduler scheduler;
    @Autowired LikeCountSynchronizer synchronizer;
    @Autowired EntityManagerFactory entityManagers;
    @Autowired DataSource dataSource;
    @Autowired TransactionTemplate tx;
    @Autowired LikeCountDelivery delivery;
    @Autowired @Qualifier("likesRedisTemplate") RedisTemplate<String, Object> cache;
    @Autowired @Qualifier("redisLikesConnectionFactory") LettuceConnectionFactory connections;

    private User a;
    private User b;
    private Post post;
    private String key;

    @BeforeEach
    void createFixtures() {
        assertThat(connections.getDatabase()).isEqualTo(1);
        a = users.saveAndFlush(UserFixture.user(UlidCreator.getUlid().toString(), "가"));
        b = users.saveAndFlush(UserFixture.user(UlidCreator.getUlid().toString(), "나"));
        post = posts.saveAndFlush(PostFixture.post(UlidCreator.getUlid().toString(), a));
        key = "post:like:" + post.getId();
        assertThat(cache.hasKey(key)).isFalse();
    }

    @AfterEach
    void removeTestKey() {
        if (key != null) {
            cache.delete(key);
        }
    }

    @Test
    void restoredRedisCountTracksCommittedAddsAndCancellations() {
        likes.saveAndFlush(new Like(b, post));
        assertThat(service.getLikeCount(post.getId())).isEqualTo(1);
        assertCounts(1);
        assertThat(service.getLikeCount(post.getId())).isEqualTo(1);

        service.toggleLike(a, post.getId());
        assertCounts(2);
        assertThat(likes.existsById(new UserPostLikeId(a.getId(), post.getId()))).isTrue();
        service.toggleLike(b, post.getId());
        assertCounts(1);
        assertThat(likes.existsById(new UserPostLikeId(b.getId(), post.getId()))).isFalse();
        service.toggleLike(a, post.getId());
        assertCounts(0);
    }

    @Test
    void cancellingTheLastLikeWithNoCacheStoresZero() {
        likes.saveAndFlush(new Like(a, post));

        service.toggleLike(a, post.getId());

        assertThat(likes.existsById(new UserPostLikeId(a.getId(), post.getId()))).isFalse();
        assertCounts(0);
    }

    @Test
    void cancellingWithNoCacheKeepsTheOtherMembersLike() {
        likes.saveAndFlush(new Like(a, post));
        likes.saveAndFlush(new Like(b, post));

        service.toggleLike(a, post.getId());

        assertThat(likes.existsById(new UserPostLikeId(a.getId(), post.getId()))).isFalse();
        assertThat(likes.existsById(new UserPostLikeId(b.getId(), post.getId()))).isTrue();
        assertCounts(1);
    }

    @Test
    void firstLikeWithNoCacheIsCountedOnce() {
        assertThat(likes.countByUserPostLikeIdPostId(post.getId())).isZero();

        service.toggleLike(a, post.getId());

        assertThat(likes.existsById(new UserPostLikeId(a.getId(), post.getId()))).isTrue();
        assertCounts(1);
    }

    @Test
    void addingWithNoCacheIncludesTheOtherMembersLike() {
        likes.saveAndFlush(new Like(b, post));

        service.toggleLike(a, post.getId());

        assertThat(likes.existsById(new UserPostLikeId(a.getId(), post.getId()))).isTrue();
        assertThat(likes.existsById(new UserPostLikeId(b.getId(), post.getId()))).isTrue();
        assertCounts(2);
    }

    @Test
    void schedulerCommitsCachedCountAndLeavesUncachedPostUntouched() {
        Post uncached = PostFixture.post(UlidCreator.getUlid().toString(), b);
        uncached.updateLikeCount(5);
        posts.saveAndFlush(uncached);
        likes.saveAndFlush(new Like(a, post));
        likes.saveAndFlush(new Like(b, post));
        assertThat(service.getLikeCount(post.getId())).isEqualTo(2);
        assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isZero();
        assertThat(cache.hasKey("post:like:" + uncached.getId())).isFalse();

        scheduler.synLikeCount();

        // The scheduler transaction has committed; these repository reads open new transactions.
        assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isEqualTo(2);
        assertThat(posts.findById(uncached.getId()).orElseThrow().getLikeCount()).isEqualTo(5);
        assertCounts(2);
    }

    @Test
    void twoCachedPostsCommitInIndependentDatabaseTransactions() {
        Post second = posts.saveAndFlush(PostFixture.post(UlidCreator.getUlid().toString(), b));
        String secondKey = "post:like:" + second.getId();
        var transactions = new java.util.HashMap<String, Object>();
        try {
            cache.opsForValue().set(key, 3);
            cache.opsForValue().set(secondKey, 4);

            synchronizer.syncAll(id -> {
                transactions.put(id, TransactionSynchronizationManager.getResource(entityManagers));
                return delivery.isPending(id);
            });

            assertThat(transactions).extractingByKeys(post.getId(), second.getId())
                    .doesNotContainNull().doesNotHaveDuplicates();
            assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isEqualTo(3);
            assertThat(posts.findById(second.getId()).orElseThrow().getLikeCount()).isEqualTo(4);
        } finally {
            cache.delete(secondKey);
        }
    }

    @ParameterizedTest(name = "initial={0}, same member={1}")
    @CsvSource({"false,true", "true,true", "false,false", "true,false"})
    void overlappingTogglesObserveTheLastCommittedMembership(boolean initiallyLiked, boolean sameMember) throws Exception {
        if (initiallyLiked) likes.saveAndFlush(new Like(a, post));
        User second = sameMember ? a : b;
        var firstPaused = new CountDownLatch(1);
        var releaseFirst = new CountDownLatch(1);
        var isFirst = new ThreadLocal<Boolean>();
        // Pause the legacy late save/delete, or the serialized writer immediately before its decision.
        MethodInterceptor gate = invocation -> {
            String method = invocation.getMethod().getName();
            if (Boolean.TRUE.equals(isFirst.get()) && Set.of("addMembership", "removeMembership").contains(method)) {
                firstPaused.countDown();
                if (!releaseFirst.await(12, TimeUnit.SECONDS)) throw new AssertionError("first writer timed out");
            }
            return invocation.proceed();
        };
        Advised proxy = (Advised) likes;
        proxy.addAdvice(0, gate);
        var workers = Executors.newFixedThreadPool(2);
        try {
            var first = workers.submit(() -> {
                isFirst.set(true);
                try { service.toggleLike(a, post.getId()); }
                finally { isFirst.remove(); }
            });
            assertThat(firstPaused.await(10, TimeUnit.SECONDS)).isTrue();
            var secondRequest = workers.submit(() -> {
                long start = System.nanoTime();
                service.toggleLike(second, post.getId());
                return (System.nanoTime() - start) / 1000;
            });
            // Release A when B has either committed on the old path or reached an actual database lock.
            awaitCompletionOrLock(secondRequest);
            long release = System.nanoTime();
            releaseFirst.countDown();
            first.get(12, TimeUnit.SECONDS);
            long secondMicros = secondRequest.get(12, TimeUnit.SECONDS);
            System.out.printf("LIKE_WAIT initial=%b same=%b second-us=%d release-to-completion-us=%d%n",
                    initiallyLiked, sameMember, secondMicros, (System.nanoTime() - release) / 1000);
        } finally {
            releaseFirst.countDown();
            workers.shutdownNow();
            try { assertThat(workers.awaitTermination(12, TimeUnit.SECONDS)).isTrue(); }
            finally { proxy.removeAdvice(gate); }
        }
        int expected = sameMember ? (initiallyLiked ? 1 : 0) : (initiallyLiked ? 1 : 2);
        assertThat(likes.existsById(new UserPostLikeId(a.getId(), post.getId())))
                .isEqualTo(sameMember ? initiallyLiked : !initiallyLiked);
        if (!sameMember) assertThat(likes.existsById(new UserPostLikeId(b.getId(), post.getId()))).isTrue();
        assertCounts(expected);
        scheduler.synLikeCount();
        assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isEqualTo(expected);
    }

    @ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(booleans = {true, false})
    void firstLikesOnDifferentPostsBothCommit(boolean sameMember) throws Exception {
        var other = posts.saveAndFlush(PostFixture.post(UlidCreator.getUlid().toString(), b));
        var beforeInsert = new CyclicBarrier(2);
        MethodInterceptor gate = call -> {
            if (call.getMethod().getName().equals("addMembership")) beforeInsert.await(8, TimeUnit.SECONDS);
            return call.proceed();
        };
        Advised proxy = (Advised) likes;
        proxy.addAdvice(0, gate);
        var workers = Executors.newFixedThreadPool(2);
        try {
            long start = System.nanoTime();
            var first = workers.submit(() -> service.toggleLike(a, post.getId()));
            var next = workers.submit(() -> service.toggleLike(sameMember ? a : b, other.getId()));
            int committed = 0;
            Throwable failure = null;
            for (var request : java.util.List.of(first, next)) {
                try { request.get(12, TimeUnit.SECONDS); committed++; }
                catch (ExecutionException e) { failure = e.getCause(); }
            }
            System.out.printf("REVIEW_FIRST sameMember=%s committed=%d/2 elapsed_us=%d%n",
                    sameMember, committed, (System.nanoTime() - start) / 1000);
            if (failure != null) throw new AssertionError("both transactions must commit", failure);
            assertCounts(1);
            assertThat(likes.countByUserPostLikeIdPostId(other.getId())).isOne();
            assertThat(cache.opsForValue().get("post:like:" + other.getId())).isEqualTo("1");
        } finally {
            workers.shutdownNow();
            try { assertThat(workers.awaitTermination(12, TimeUnit.SECONDS)).isTrue(); }
            finally { proxy.removeAdvice(gate); cache.delete("post:like:" + other.getId()); }
        }
    }

    private void awaitCompletionOrLock(Future<?> request) throws Exception {
        try (var connection = dataSource.getConnection(); var query = connection.createStatement()) {
            String sql = connection.getMetaData().getDatabaseProductName().equals("MySQL")
                    ? "select count(*) from performance_schema.data_lock_waits"
                    : "select count(*) from information_schema.sessions where blocker_id is not null";
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
            while (!request.isDone() && System.nanoTime() < deadline) {
                try (var result = query.executeQuery(sql)) {
                    result.next();
                    if (result.getInt(1) > 0) return;
                }
                Thread.sleep(5);
            }
            assertThat(request.isDone()).as("second writer completed or reached a database lock").isTrue();
        }
    }

    @Test
    void rollbackOfOneMemberLeavesOnlyTheOtherCommittedToggle() throws Exception {
        cache.opsForValue().set(key, 0);
        var worker = Executors.newSingleThreadExecutor();
        try {
            Future<?> second = tx.execute(status -> {
                service.toggleLike(a, post.getId());
                var waiting = worker.submit(() -> service.toggleLike(b, post.getId()));
                try {
                    awaitCompletionOrLock(waiting);
                    assertThat(waiting.isDone()).isFalse();
                    assertThat(cache.opsForValue().get(key)).isEqualTo("0");
                    status.setRollbackOnly();
                    return waiting;
                } catch (Exception e) {
                    throw new AssertionError(e);
                }
            });
            second.get(12, TimeUnit.SECONDS);
        } finally {
            worker.shutdownNow();
            assertThat(worker.awaitTermination(12, TimeUnit.SECONDS)).isTrue();
        }
        assertThat(likes.existsById(new UserPostLikeId(a.getId(), post.getId()))).isFalse();
        assertThat(likes.existsById(new UserPostLikeId(b.getId(), post.getId()))).isTrue();
        assertCounts(1);
        scheduler.synLikeCount();
        assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isEqualTo(1);
    }

    @Test
    void delayedCommitNotificationAndOverlappingBatchDoNotReplayAnOldDelta() throws Exception {
        cache.opsForValue().set(key, 0);
        var committed = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var worker = Executors.newSingleThreadExecutor();
        try {
            var first = worker.submit(() -> tx.executeWithoutResult(status -> {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override public void afterCommit() {
                        committed.countDown();
                        try {
                            if (!release.await(12, TimeUnit.SECONDS)) throw new AssertionError("delivery timeout");
                        } catch (InterruptedException e) {
                            Thread.currentThread().interrupt();
                            throw new AssertionError(e);
                        }
                    }
                });
                service.toggleLike(a, post.getId());
            }));
            try {
                assertThat(committed.await(10, TimeUnit.SECONDS)).isTrue();
                assertThat(likes.countByUserPostLikeIdPostId(post.getId())).isOne();
                assertThat(cache.opsForValue().get(key)).isEqualTo("0");
                service.toggleLike(b, post.getId());
                assertCounts(2);
                scheduler.synLikeCount();
            } finally {
                release.countDown();
            }
            first.get(12, TimeUnit.SECONDS);
            assertCounts(2);
            assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isEqualTo(2);
        } finally {
            release.countDown();
            worker.shutdownNow();
            assertThat(worker.awaitTermination(12, TimeUnit.SECONDS)).isTrue();
        }
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void committedWriteWithUnavailableRedisIsRepairedByNextBatch(boolean warm) {
        if (warm) cache.opsForValue().set(key, 0);
        connections.stop();
        try {
            service.toggleLike(a, post.getId());
            assertThat(likes.countByUserPostLikeIdPostId(post.getId())).isOne();
        } finally {
            connections.start();
        }
        scheduler.synLikeCount();
        assertCounts(1);
        assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isOne();
    }

    @Test
    void repeatedDeliveryAfterLaterCommitUsesCurrentRelations() {
        service.toggleLike(a, post.getId());
        service.toggleLike(b, post.getId());
        var oldNotification = new LikeCountDelivery.Changed(post.getId());
        delivery.onCommitted(oldNotification);
        delivery.onCommitted(oldNotification);
        assertCounts(2);
        scheduler.synLikeCount();
        assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isEqualTo(2);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void batchOnlyBlocksWriterForTheCurrentPost(boolean earlierPost) throws Exception {
        service.toggleLike(a, post.getId());
        String laterId = "Z" + post.getId().substring(1);
        if (earlierPost) {
            posts.saveAndFlush(PostFixture.post(laterId, a));
            cache.opsForValue().set("post:like:" + laterId, 0);
        }
        var locked = new CountDownLatch(1);
        var resume = new CountDownLatch(1);
        var batching = new ThreadLocal<Boolean>();
        MethodInterceptor holdBatchLock = call -> {
            Object result = call.proceed();
            if (Boolean.TRUE.equals(batching.get()) && call.getMethod().getName().equals("lockForLikeUpdate")
                    && (earlierPost ? laterId : post.getId()).equals(call.getArguments()[0])) {
                locked.countDown();
                if (!resume.await(12, TimeUnit.SECONDS)) throw new AssertionError("batch lock timeout");
            }
            return result;
        };
        Advised proxy = (Advised) posts;
        proxy.addAdvice(0, holdBatchLock);
        var workers = Executors.newFixedThreadPool(2);
        try {
            var batch = workers.submit(() -> {
                batching.set(true);
                try { scheduler.synLikeCount(); } finally { batching.remove(); }
            });
            assertThat(locked.await(10, TimeUnit.SECONDS)).isTrue();
            var toggle = workers.submit(() -> {
                long start = System.nanoTime();
                service.toggleLike(b, post.getId());
                return (System.nanoTime() - start) / 1000;
            });
            awaitCompletionOrLock(toggle);
            boolean completedBeforeRelease = toggle.isDone();
            if (!completedBeforeRelease) Thread.sleep(250); // controlled delay after observing a real DB lock
            resume.countDown();
            batch.get(12, TimeUnit.SECONDS);
            long micros = toggle.get(12, TimeUnit.SECONDS);
            System.out.printf("REVIEW_BATCH earlier=%b beforeRelease=%b committed=1 elapsed_us=%d%n",
                    earlierPost, completedBeforeRelease, micros);
            assertThat(completedBeforeRelease).isEqualTo(earlierPost);
            assertCounts(2);
            assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isOne();
            scheduler.synLikeCount();
            assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isEqualTo(2);
        } finally {
            resume.countDown();
            workers.shutdownNow();
            try { assertThat(workers.awaitTermination(12, TimeUnit.SECONDS)).isTrue(); }
            finally { proxy.removeAdvice(holdBatchLock); cache.delete("post:like:" + laterId); }
        }
    }

    @Test
    void toggleUsesTheCommittedRelationEvenIfOuterTransactionReadAnOlderSnapshot() {
        var member = new UserPostLikeId(a.getId(), post.getId());
        try (var worker = Executors.newSingleThreadExecutor()) {
            tx.executeWithoutResult(status -> {
                assertThat(likes.existsById(member)).isFalse();
                try {
                    worker.submit(() -> service.toggleLike(a, post.getId())).get(8, TimeUnit.SECONDS);
                } catch (Exception e) {
                    throw new AssertionError(e);
                }
                service.toggleLike(a, post.getId());
            });
        }
        assertThat(likes.existsById(member)).isFalse();
        assertCounts(0);
        scheduler.synLikeCount();
        assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isZero();
    }

    @Test
    void repeatedToggleInsideOneTransactionReadsItsOwnInsert() {
        tx.executeWithoutResult(status -> {
            service.toggleLike(a, post.getId());
            service.toggleLike(a, post.getId());
        });
        assertCounts(0);
    }

    @Test
    void failedMiddleCommitDoesNotRollBackEarlierOrSkipLaterPosts() {
        String middleId = "Y" + post.getId().substring(1);
        String lastId = "Z" + post.getId().substring(1);
        posts.saveAndFlush(PostFixture.post(middleId, a));
        posts.saveAndFlush(PostFixture.post(lastId, b));
        cache.opsForValue().set(key, 1);
        cache.opsForValue().set("post:like:" + middleId, 2);
        cache.opsForValue().set("post:like:" + lastId, 3);
        var failures = new java.util.concurrent.atomic.AtomicInteger();
        MethodInterceptor failMiddleCommit = call -> {
            Object result = call.proceed();
            if (call.getMethod().getName().equals("lockForLikeUpdate") && middleId.equals(call.getArguments()[0])) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override public void beforeCommit(boolean readOnly) {
                        failures.incrementAndGet();
                        throw new IllegalStateException("injected middle post commit failure");
                    }
                });
            }
            return result;
        };
        Advised proxy = (Advised) posts;
        try {
            proxy.addAdvice(0, failMiddleCommit);
            Throwable error;
            try { error = org.assertj.core.api.Assertions.catchThrowable(scheduler::synLikeCount); }
            finally { proxy.removeAdvice(failMiddleCommit); }
            assertThat(failures.get()).isOne();
            var committedCounts = java.util.List.of(post.getId(), middleId, lastId).stream()
                    .map(id -> posts.findById(id).orElseThrow().getLikeCount()).toList();
            System.out.printf("REVIEW_ISOLATION afterFailure=%s%n", committedCounts);
            assertThat(committedCounts).containsExactly(1, 0, 3);
            assertThat(error).isNull();
            scheduler.synLikeCount();
            assertThat(posts.findById(middleId).orElseThrow().getLikeCount()).isEqualTo(2);
        } finally {
            cache.delete("post:like:" + middleId);
            cache.delete("post:like:" + lastId);
        }
    }

    @Test
    void lateMissReturnsTheCommittedWinnerAndBatchesKeepItsCount() {
        int response = afterConcurrentLike(() -> service.getLikeCount(post.getId()));
        int relations = likes.countByUserPostLikeIdPostId(post.getId());
        Object stored = cache.opsForValue().get(key);
        int nextHit = service.getLikeCount(post.getId());
        scheduler.synLikeCount();
        int firstBatch = posts.findById(post.getId()).orElseThrow().getLikeCount();
        scheduler.synLikeCount();
        int secondBatch = posts.findById(post.getId()).orElseThrow().getLikeCount();

        assertThat(java.util.List.of(response, relations, stored, nextHit, firstBatch, secondBatch))
                .as("response, committed relations, Redis, next HIT, first and second batch")
                .containsExactly(1, 1, "1", 1, 1, 1);
    }

    @Test
    void disappearingWinnerReturnsFreshCommittedCountWithoutRepopulatingTheKey() {
        // Remove only this fixture's key between the failed SETNX and its real Redis GET.
        var reader = new LikeCountCache(likes, cache) {
            int reads;
            @Override Integer readByKey(String lookupKey) {
                if (++reads == 2) assertThat(cache.delete(lookupKey)).isTrue();
                return super.readByKey(lookupKey);
            }
        };
        int response = afterConcurrentLike(() -> tx.execute(status -> reader.getLikeCount(post.getId())));

        assertThat(reader.reads).isEqualTo(2);
        assertThat(likes.countByUserPostLikeIdPostId(post.getId())).isOne();
        assertThat(cache.hasKey(key)).isFalse();
        assertThat(response).isOne();
        assertThat(service.getLikeCount(post.getId())).isOne();
        assertCounts(1);
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void batchMissKeepsIndependentWinnersAndRecountsOnlyVanishedKeys(boolean vanish) throws Exception {
        var second = posts.saveAndFlush(PostFixture.post(UlidCreator.getUlid().toString(), a));
        var coldId = UlidCreator.getUlid().toString();
        var stableId = UlidCreator.getUlid().toString();
        var ids = java.util.List.of(post.getId(), stableId, second.getId(), coldId);
        var calls = new java.util.ArrayList<java.util.List<String>>();
        var groups = new java.util.ArrayList<java.util.List<String>>();
        var firstCount = new CountDownLatch(1);
        var reader = Thread.currentThread();
        var counts = new LikeCountCache(likes, cache) {
            @Override java.util.List<Object> readPage(java.util.List<String> postIds) {
                calls.add(java.util.List.copyOf(postIds));
                if (vanish && calls.size() == 2) {
                    cache.delete(java.util.List.of(key, "post:like:" + second.getId()));
                }
                return super.readPage(postIds);
            }
        };
        var proxy = (Advised) likes;
        cache.opsForValue().set("post:like:" + stableId, 7);
        try (var worker = Executors.newSingleThreadExecutor()) {
            var writer = worker.submit(() -> {
                if (!firstCount.await(8, TimeUnit.SECONDS)) throw new AssertionError("group count timeout");
                service.toggleLike(b, post.getId());
                service.toggleLike(b, second.getId());
                return null;
            });
            MethodInterceptor gate = call -> {
                Object result = call.proceed();
                if (reader == Thread.currentThread() && call.getMethod().getName().equals("countByPostIds")) {
                    @SuppressWarnings("unchecked")
                    var queried = (java.util.List<String>) call.getArguments()[0];
                    groups.add(java.util.List.copyOf(queried));
                    if (firstCount.getCount() == 1) {
                        firstCount.countDown();
                        writer.get(8, TimeUnit.SECONDS);
                    }
                }
                return result;
            };
            proxy.addAdvice(0, gate);
            try {
                var result = tx.execute(status -> counts.getLikeCounts(ids));
                assertThat(result).containsExactlyInAnyOrderEntriesOf(
                        java.util.Map.of(post.getId(), 1, stableId, 7, second.getId(), 1, coldId, 0));
                var losers = java.util.List.of(post.getId(), second.getId());
                assertThat(calls).containsExactly(ids, losers);
                assertThat(groups.getFirst()).containsExactly(post.getId(), second.getId(), coldId);
                assertThat(groups).hasSize(vanish ? 2 : 1);
                if (vanish) assertThat(groups.getLast()).isEqualTo(losers);
                for (String id : losers) assertThat(cache.hasKey("post:like:" + id)).isEqualTo(!vanish);
                assertThat(cache.opsForValue().get("post:like:" + coldId)).isEqualTo("0");
                assertThat(counts.getLikeCounts(ids)).isEqualTo(result);
                scheduler.synLikeCount();
                assertCounts(1);
                assertThat(posts.findById(post.getId()).orElseThrow().getLikeCount()).isOne();
            } finally {
                writer.cancel(true);
                proxy.removeAdvice(gate);
            }
        } finally {
            cache.delete(ids.stream().map(id -> "post:like:" + id).toList());
        }
    }

    private int afterConcurrentLike(java.util.function.IntSupplier read) {
        var counted = new CountDownLatch(1);
        var reader = Thread.currentThread();
        try (var worker = Executors.newSingleThreadExecutor()) {
            var writer = worker.submit(() -> {
                if (!counted.await(8, TimeUnit.SECONDS)) throw new AssertionError("reader did not count");
                service.toggleLike(b, post.getId());
                return null;
            });
            MethodInterceptor pauseAfterCount = call -> {
                Object result = call.proceed();
                if (Thread.currentThread() == reader && counted.getCount() == 1
                        && call.getMethod().getName().equals("countByUserPostLikeIdPostId")) {
                    assertThat(result).isEqualTo(0);
                    counted.countDown();
                    writer.get(8, TimeUnit.SECONDS);
                    assertThat(cache.opsForValue().get(key)).isEqualTo("1");
                }
                return result;
            };
            Advised proxy = (Advised) likes;
            proxy.addAdvice(0, pauseAfterCount);
            try {
                int result = read.getAsInt();
                assertThat(counted.getCount()).isZero();
                return result;
            } finally {
                writer.cancel(true);
                proxy.removeAdvice(pauseAfterCount);
            }
        }
    }

    private void assertCounts(int expected) {
        assertThat(likes.countByUserPostLikeIdPostId(post.getId())).isEqualTo(expected);
        try (var connection = connections.getConnection()) {
            byte[] stored = connection.stringCommands().get(key.getBytes(StandardCharsets.UTF_8));
            assertThat(stored).isEqualTo(Integer.toString(expected).getBytes(StandardCharsets.UTF_8));
        }
    }
}
