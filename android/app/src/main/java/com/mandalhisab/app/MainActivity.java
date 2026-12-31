package com.mandalhisab.app;

import android.os.Bundle;
import android.webkit.WebView;

import androidx.core.splashscreen.SplashScreen;
import androidx.core.splashscreen.SplashScreenViewProvider;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private LaunchAnimation launch;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Android's own launch screen (the still logo) hands over to LaunchAnimation at its first frame
        SplashScreen.installSplashScreen(this).setOnExitAnimationListener(SplashScreenViewProvider::remove);
        // app-only plugins must be registered before the bridge starts
        registerPlugin(WebPrintPlugin.class);
        registerPlugin(SharedImagePlugin.class);
        registerPlugin(AppShortcutsPlugin.class);
        registerPlugin(AppReviewPlugin.class);
        super.onCreate(savedInstanceState);
        // a fresh start only, not when Android brings the screen back (e.g. after a settings change)
        if (savedInstanceState == null && getBridge() != null) showLaunchAnimation();
    }

    private void showLaunchAnimation() {
        launch = new LaunchAnimation(this);
        getBridge().addWebViewListener(
            new WebViewListener() {
                @Override
                public void onPageStarted(WebView webView) {
                    if (launch != null) launch.onPageStarted();
                }

                @Override
                public void onPageLoaded(WebView webView) {
                    if (launch != null) launch.onPageLoaded();
                }
            }
        );
        launch.show();
    }

    @Override
    public void onDestroy() {
        if (launch != null) launch.remove();
        launch = null;
        super.onDestroy();
    }
}
