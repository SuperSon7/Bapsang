package com.vani.week4.backend.interaction.service;

import org.junit.jupiter.api.Test;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class LikeCountDeliveryTest {
    @Test
    void olderRetryCannotHideANewerDeliveryFailure() throws Exception {
        var sync = mock(LikeCountSynchronizer.class);
        var delivery = new LikeCountDelivery(sync);
        var change = new LikeCountDelivery.Changed("p");
        var repairing = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        doThrow(new IllegalStateException("first delivery failed"))
                .doAnswer(invocation -> {
                    repairing.countDown();
                    if (!release.await(5, TimeUnit.SECONDS)) throw new AssertionError("retry timed out");
                    return null;
                })
                .doThrow(new IllegalStateException("second delivery failed"))
                .doNothing().when(sync).refreshCommitted("p");

        delivery.onCommitted(change);
        try (var worker = Executors.newSingleThreadExecutor()) {
            var older = worker.submit(delivery::retryPending);
            try {
                assertThat(repairing.await(5, TimeUnit.SECONDS)).isTrue();
                assertThat(delivery.isPending("p")).isTrue();
                delivery.onCommitted(change);
            } finally {
                release.countDown();
            }
            older.get(5, TimeUnit.SECONDS);
        }
        assertThat(delivery.isPending("p")).isTrue();
        delivery.retryPending();
        assertThat(delivery.isPending("p")).isFalse();
        verify(sync, times(4)).refreshCommitted("p");
    }
}
