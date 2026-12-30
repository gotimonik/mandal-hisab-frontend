package com.mandalhisab.app;

import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.net.Uri;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * "Share → MandalHisab" for a picture, e.g. a payment screenshot from Google Pay or PhonePe
 * (the ACTION_SEND filter in AndroidManifest.xml). The picture is made smaller and kept in memory;
 * the page hears "shared" (also when the share opened the app: the event waits for the page) and
 * asks for it once with take(). See onSharedImage in src/lib/native-plugins.ts.
 */
@CapacitorPlugin(name = "SharedImage")
public class SharedImagePlugin extends Plugin {
    /** the same limit as the web page's own (src/features/personal/bill-image.ts) */
    private static final int MAX_SIDE = 2000;

    private String pending;

    /** Runs for a new share, and for the intent that started the app (BridgeActivity passes it on). */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        // opened again from the recent apps list: that picture was already used
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        final String type = intent.getType();
        final Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        // the activity may be made again with the same intent (e.g. after a settings change): once is enough
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_STREAM);
        if (uri == null || type == null || !type.startsWith("image/")) return;
        // only a picture another app offers: never a path, or this app's own files
        String authority = uri.getAuthority();
        if (!ContentResolver.SCHEME_CONTENT.equals(uri.getScheme()) || authority == null || authority.startsWith(getContext().getPackageName())) return;

        new Thread(() -> {
            String data = read(uri);
            if (data == null) return;
            synchronized (this) {
                pending = data;
            }
            notifyListeners("shared", new JSObject(), true);
        }).start();
    }

    @PluginMethod
    public void take(PluginCall call) {
        JSObject result = new JSObject();
        synchronized (this) {
            if (pending != null) result.put("data", pending);
            pending = null;
        }
        call.resolve(result);
    }

    /** The picture as a JPEG of at most MAX_SIDE, in base64; null if it can't be read. */
    private String read(Uri uri) {
        try {
            ContentResolver resolver = getContext().getContentResolver();
            BitmapFactory.Options size = new BitmapFactory.Options();
            size.inJustDecodeBounds = true;
            try (InputStream in = resolver.openInputStream(uri)) {
                BitmapFactory.decodeStream(in, null, size);
            }
            int longest = Math.max(size.outWidth, size.outHeight);
            if (longest <= 0) return null;
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inSampleSize = 1;
            while (longest / (options.inSampleSize * 2) >= MAX_SIDE) options.inSampleSize *= 2;
            Bitmap picture;
            try (InputStream in = resolver.openInputStream(uri)) {
                picture = BitmapFactory.decodeStream(in, null, options);
            }
            if (picture == null) return null;
            float scale = Math.min(1f, (float) MAX_SIDE / Math.max(picture.getWidth(), picture.getHeight()));
            int width = Math.max(1, Math.round(picture.getWidth() * scale));
            int height = Math.max(1, Math.round(picture.getHeight() * scale));
            // on white: a see-through PNG would turn black as a JPEG
            Bitmap flat = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(flat);
            canvas.drawColor(Color.WHITE);
            canvas.drawBitmap(Bitmap.createScaledBitmap(picture, width, height, true), 0, 0, null);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            flat.compress(Bitmap.CompressFormat.JPEG, 92, out);
            return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Exception | OutOfMemoryError e) {
            return null;
        }
    }
}
