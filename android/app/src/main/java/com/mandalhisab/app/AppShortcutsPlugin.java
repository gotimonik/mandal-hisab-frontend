package com.mandalhisab.app;

import android.annotation.TargetApi;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * The shortcuts shown when the app's icon is pressed and held. The page sets them (in the app's
 * language, for the person's own Mandal: src/lib/app-shortcuts.ts). A tap opens the app with a
 * mandalhisab.com address, which the page handles like any link that opens the app ("appUrlOpen").
 */
@CapacitorPlugin(name = "AppShortcuts")
public class AppShortcutsPlugin extends Plugin {
    private static final String SITE = "https://mandalhisab.com";
    private static final int MOST = 4;

    @PluginMethod
    public void set(PluginCall call) {
        // Android 7.0 has no shortcuts: nothing to do
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) call.resolve(new JSObject());
        else setShortcuts(call);
    }

    @TargetApi(Build.VERSION_CODES.N_MR1)
    private void setShortcuts(PluginCall call) {
        try {
            JSArray items = call.getArray("items", new JSArray());
            List<ShortcutInfo> list = new ArrayList<>();
            for (int i = 0; i < items.length() && i < MOST; i++) {
                JSONObject item = items.getJSONObject(i);
                String path = item.getString("path");
                // only pages of this app
                if (!path.startsWith("/") || path.startsWith("//")) continue;
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + path));
                intent.setClass(getContext(), MainActivity.class);
                list.add(
                    new ShortcutInfo.Builder(getContext(), item.getString("id"))
                        .setShortLabel(item.getString("label"))
                        .setLongLabel(item.getString("label"))
                        .setIcon(Icon.createWithResource(getContext(), icon(item.getString("id"))))
                        .setIntent(intent)
                        .setRank(i)
                        .build()
                );
            }
            ShortcutManager manager = getContext().getSystemService(ShortcutManager.class);
            if (manager != null && manager.setDynamicShortcuts(list)) call.resolve(new JSObject());
            else call.reject("The phone didn't take the shortcuts now");
        } catch (Exception e) {
            call.reject("Shortcuts couldn't be set", e);
        }
    }

    private static int icon(String id) {
        switch (id) {
            case "paid":
                return R.drawable.ic_shortcut_paid;
            case "spend":
                return R.drawable.ic_shortcut_spend;
            case "shot":
                return R.drawable.ic_shortcut_shot;
            default:
                return R.drawable.ic_shortcut_coins;
        }
    }
}
