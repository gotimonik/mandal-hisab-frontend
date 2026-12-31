package com.mandalhisab.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/**
 * Google Play's own rating card inside the app. When to ask is decided by the page
 * (src/lib/app-review.ts); whether it really shows is up to Google Play, which doesn't say.
 */
@CapacitorPlugin(name = "AppReview")
public class AppReviewPlugin extends Plugin {

    @PluginMethod
    public void ask(PluginCall call) {
        // nothing depends on the result: no Play Store on the phone, or asked too often, is fine
        call.resolve();
        if (getActivity() == null) return;
        ReviewManager manager = ReviewManagerFactory.create(getContext());
        manager
            .requestReviewFlow()
            .addOnSuccessListener(info -> {
                if (getActivity() != null && !getActivity().isFinishing()) manager.launchReviewFlow(getActivity(), info);
            });
    }
}
