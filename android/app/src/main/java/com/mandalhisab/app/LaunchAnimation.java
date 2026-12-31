package com.mandalhisab.app;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.graphics.ImageDecoder;
import android.graphics.drawable.Animatable2;
import android.graphics.drawable.AnimatedImageDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.annotation.RequiresApi;

/**
 * The opening animation: over the page while it loads, the logo turns 3D, a page turns and the pen
 * writes ₹ (res/raw/launch_logo.webp: 1.7 s, its first and last frames are the flat logo). It starts
 * exactly where Android's own launch screen shows the logo, so one becomes the other, and goes away
 * once it has played and the page has loaded. A tap ends it early when the page is ready.
 *
 * Only the still logo is shown before Android 9, when animations are turned off on the phone, or if
 * the picture can't be read: nothing here may keep the app from opening.
 */
final class LaunchAnimation {

    /** never longer than this, however slow the page */
    private static final long LONGEST_MS = 15000;
    /** a page that hands over to another one right away (e.g. to the offline page) isn't the one to show */
    private static final long SETTLE_MS = 150;

    // Same drawing as drawable/splash_icon (288dp): 440.6 units of the logo are 150dp wide there.
    private static final float DP_PER_UNIT = 150f / 440.6f;
    /** the animation's frame is 640 units wide, its middle 6 units above the logo's */
    private static final float FRAME_DP = 640 * DP_PER_UNIT;
    private static final float FRAME_UP_DP = 6 * DP_PER_UNIT;

    private final Activity activity;
    private final float density;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable settled = () -> {
        loaded = true;
        endIfReady();
    };

    private FrameLayout cover;
    private Drawable playing;
    private boolean played;
    private boolean loaded;

    LaunchAnimation(Activity activity) {
        this.activity = activity;
        this.density = activity.getResources().getDisplayMetrics().density;
    }

    void show() {
        cover = new FrameLayout(activity);
        cover.setBackgroundColor(activity.getColor(R.color.splash_background));
        cover.setClickable(true);
        cover.setContentDescription(activity.getString(R.string.app_name));
        cover.setOnClickListener(v -> {
            played = true;
            endIfReady();
        });

        View colours = new View(activity);
        colours.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] { 0xFF4F46E5, 0xFF5B21B6 }));
        colours.setAlpha(0f);
        cover.addView(colours, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        FrameLayout logo = new FrameLayout(activity);
        ImageView still = new ImageView(activity);
        still.setImageResource(R.drawable.splash_logo);
        logo.addView(still, middle(288, 288));
        ImageView moving = new ImageView(activity);
        moving.setTranslationY(-FRAME_UP_DP * density);
        logo.addView(moving, middle(FRAME_DP, FRAME_DP));
        cover.addView(logo, middle(288, 288));

        ImageView name = new ImageView(activity);
        name.setImageResource(R.drawable.launch_name);
        name.setAlpha(0f);
        name.setTranslationY(118 * density);
        cover.addView(name, middle(200, 40));

        ((ViewGroup) activity.getWindow().getDecorView()).addView(
            cover,
            new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        );
        main.postDelayed(this::remove, LONGEST_MS);

        // from Android's plain launch screen to ours: the colours, the name and a slightly bigger logo
        colours.animate().alpha(1f).setDuration(350);
        name.animate().alpha(1f).setStartDelay(120).setDuration(300);
        logo.animate().scaleX(1.3f).scaleY(1.3f).translationY(-24 * density).setDuration(500).setInterpolator(new DecelerateInterpolator());

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && ValueAnimator.areAnimatorsEnabled()) {
            play(still, moving);
        } else {
            played = true;
        }
    }

    @RequiresApi(Build.VERSION_CODES.P)
    private void play(ImageView still, ImageView moving) {
        new Thread(
            () -> {
                try {
                    Drawable d = ImageDecoder.decodeDrawable(ImageDecoder.createSource(activity.getResources(), R.raw.launch_logo));
                    if (!(d instanceof AnimatedImageDrawable)) throw new IllegalStateException("not animated");
                    main.post(() -> start((AnimatedImageDrawable) d, still, moving));
                } catch (Exception | OutOfMemoryError e) {
                    main.post(this::onPlayed);
                }
            },
            "launch-animation"
        )
            .start();
    }

    @RequiresApi(Build.VERSION_CODES.P)
    private void start(AnimatedImageDrawable d, ImageView still, ImageView moving) {
        if (cover == null) return;
        playing = d;
        d.setRepeatCount(0);
        d.registerAnimationCallback(
            new Animatable2.AnimationCallback() {
                @Override
                public void onAnimationEnd(Drawable drawable) {
                    onPlayed();
                }
            }
        );
        moving.setImageDrawable(d);
        still.setVisibility(View.INVISIBLE);
        d.start();
    }

    private void onPlayed() {
        played = true;
        endIfReady();
    }

    void onPageStarted() {
        loaded = false;
        main.removeCallbacks(settled);
    }

    void onPageLoaded() {
        main.removeCallbacks(settled);
        main.postDelayed(settled, SETTLE_MS);
    }

    private void endIfReady() {
        if (cover == null || !played || !loaded) return;
        final View c = cover;
        c.setClickable(false);
        c.animate().alpha(0f).setDuration(250).withEndAction(this::remove);
    }

    /** Take it down, whatever state it is in. Safe to call more than once. */
    void remove() {
        main.removeCallbacksAndMessages(null);
        if (cover == null) return;
        FrameLayout c = cover;
        cover = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && playing instanceof AnimatedImageDrawable) ((AnimatedImageDrawable) playing).stop();
        playing = null;
        c.animate().cancel();
        ViewGroup parent = (ViewGroup) c.getParent();
        if (parent != null) parent.removeView(c);
    }

    private FrameLayout.LayoutParams middle(float widthDp, float heightDp) {
        return new FrameLayout.LayoutParams(Math.round(widthDp * density), Math.round(heightDp * density), Gravity.CENTER);
    }
}
