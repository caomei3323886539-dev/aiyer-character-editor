package com.aiyer.astralarchive

import org.junit.Assert.assertEquals
import org.junit.Test

class ResourceUpdateDecisionTest {
    @Test
    fun allNotFoundIsCurrentWithoutManifest() {
        assertEquals(
            ResourceCheckDecision.NO_MANIFEST,
            resolveCheckOutcome(bestManifest = null, notFoundCount = 4, networkErrors = 0)
        )
    }

    @Test
    fun mixedTimeoutAndNotFoundIsCurrentWithoutManifest() {
        assertEquals(
            ResourceCheckDecision.NO_MANIFEST,
            resolveCheckOutcome(bestManifest = null, notFoundCount = 1, networkErrors = 3)
        )
    }

    @Test
    fun allTimeoutsAreNetworkErrors() {
        assertEquals(
            ResourceCheckDecision.NETWORK_ERROR,
            resolveCheckOutcome(bestManifest = null, notFoundCount = 0, networkErrors = 4)
        )
    }

    @Test
    fun validManifestWinsOverNotFound() {
        assertEquals(
            ResourceCheckDecision.USE_MANIFEST,
            resolveCheckOutcome(bestManifest = "signed-manifest", notFoundCount = 3, networkErrors = 0)
        )
    }
}
