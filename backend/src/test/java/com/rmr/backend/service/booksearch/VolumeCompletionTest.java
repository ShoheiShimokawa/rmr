package com.rmr.backend.service.booksearch;

import static com.rmr.backend.service.booksearch.SeriesVolumesTest.book;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClientException;

class VolumeCompletionTest {

    private final BookSearchResult lower = book("lower", "物語", "著者甲", "下", false);
    private final BookSearchResult upper = book("upper", "物語", "著者甲", "上", false);
    private BookSearchProvider ndlProvider;
    private BookSearchOrchestrator orchestrator;

    @BeforeEach
    void setUp() {
        ndlProvider = mock(BookSearchProvider.class);
        orchestrator = new BookSearchOrchestrator(ndlProvider, mock(BookSearchProvider.class),
                mock(OpenBdClient.class), mock(GoogleBooksCoverClient.class), Runnable::run, 2000);
        when(ndlProvider.search(anyString(), any())).thenReturn(List.of(lower));
    }

    @Test
    void missingVolumeIsAddedToSearchResults() {
        when(ndlProvider.searchVolumes(eq("物語"), eq("著者甲"), any())).thenReturn(List.of(lower, upper));

        assertEquals(List.of(lower, upper), orchestrator.search("物語", new BookSearchContext(null, null)));
    }

    @Test
    void searchResultsAreKeptWhenVolumeLookupFails() {
        when(ndlProvider.searchVolumes(anyString(), anyString(), any()))
                .thenThrow(new RestClientException("timeout"));

        assertEquals(List.of(lower), orchestrator.search("物語", new BookSearchContext(null, null)));
        assertTrue(orchestrator.otherVolumes("物語", "著者甲", null, "lower").isEmpty());
    }

    @Test
    void otherVolumesOfBookAreReturned() {
        when(ndlProvider.searchVolumes(eq("物語"), eq("著者甲"), any())).thenReturn(List.of(lower, upper));

        assertEquals(List.of(upper), orchestrator.otherVolumes("物語", "著者甲", null, "lower"));
    }
}
