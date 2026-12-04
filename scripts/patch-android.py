#!/usr/bin/env python3
"""Run after `npx cap add android`: adds https://smartdns.mahehub.com/c/ app links to the manifest."""
import re, sys
p = 'android/app/src/main/AndroidManifest.xml'
s = open(p, encoding='utf-8').read()
if 'smartdns.mahehub.com' not in s:
    intent = '''
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="smartdns.mahehub.com" android:pathPrefix="/c" />
            </intent-filter>
'''
    s = re.sub(r'(</activity>)', intent + r'        \1', s, count=1)
    open(p, 'w', encoding='utf-8').write(s)
print('android manifest patched')

# --- Native helper plugin: save the WireGuard .conf (file picker) and send it straight to the WireGuard app ---
import os
pkg_dir = 'android/app/src/main/java/com/mahehub/app'
os.makedirs(pkg_dir, exist_ok=True)
open(pkg_dir + '/MaheNativePlugin.java', 'w', encoding='utf-8').write('''package com.mahehub.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import android.content.ContentValues;
import android.os.Build;
import android.provider.MediaStore;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import com.wireguard.android.backend.GoBackend;
import com.wireguard.android.backend.Tunnel;
import com.wireguard.config.Config;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "MaheNative")
public class MaheNativePlugin extends Plugin {

    // Saves straight into the phone's Downloads folder (no permission needed on Android 10+).
    @PluginMethod
    public void saveToDownloads(PluginCall call) {
        String name = call.getString("name", "mahehub.conf");
        String text = call.getString("text", "");
        if (text == null || text.isEmpty()) { call.reject("empty"); return; }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) { call.reject("old_android"); return; }
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name);
            v.put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream");
            v.put(MediaStore.Downloads.RELATIVE_PATH, "Download");
            Uri uri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) { call.reject("write_failed"); return; }
            OutputStream os = getContext().getContentResolver().openOutputStream(uri, "wt");
            if (os == null) { call.reject("write_failed"); return; }
            os.write(text.getBytes(StandardCharsets.UTF_8));
            os.close();
            call.resolve();
        } catch (Exception e) {
            call.reject("write_failed");
        }
    }

    // Opens the Android "Save as" file picker (Storage Access Framework) and writes the text there.
    @PluginMethod
    public void saveFile(PluginCall call) {
        String name = call.getString("name", "mahehub.conf");
        String text = call.getString("text", "");
        if (text == null || text.isEmpty()) { call.reject("empty"); return; }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/octet-stream");
        intent.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, intent, "saveResult");
    }

    @ActivityCallback
    private void saveResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("cancelled");
            return;
        }
        try {
            Uri uri = result.getData().getData();
            OutputStream os = getContext().getContentResolver().openOutputStream(uri, "wt");
            if (os == null) { call.reject("write_failed"); return; }
            os.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
            os.close();
            JSObject ret = new JSObject();
            ret.put("uri", uri.toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("write_failed");
        }
    }

    // Sends the .conf directly to the WireGuard app (no chooser list).
    @PluginMethod
    public void openInWireGuard(PluginCall call) {
        String name = call.getString("name", "mahehub.conf");
        String text = call.getString("text", "");
        if (text == null || text.isEmpty()) { call.reject("empty"); return; }
        try {
            File dir = new File(getContext().getCacheDir(), "wg");
            if (!dir.exists()) dir.mkdirs();
            File f = new File(dir, name);
            FileOutputStream fos = new FileOutputStream(f);
            fos.write(text.getBytes(StandardCharsets.UTF_8));
            fos.close();
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("application/octet-stream");
            intent.putExtra(Intent.EXTRA_STREAM, uri);
            intent.setPackage("com.wireguard.android");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("not_installed");
        } catch (Exception e) {
            call.reject("failed");
        }
    }

    // ---------- one-tap WireGuard tunnel (runs inside this app) ----------
    private static GoBackend wgBackend;
    private static MaheTunnel wgTunnel;
    static class MaheTunnel implements Tunnel {
        public String getName() { return "mahehub"; }
        public void onStateChange(Tunnel.State s) { }
    }
    private void wgInit() {
        if (wgBackend == null) wgBackend = new GoBackend(getContext().getApplicationContext());
        if (wgTunnel == null) wgTunnel = new MaheTunnel();
    }

    @PluginMethod
    public void wgStatus(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            wgInit();
            ret.put("up", wgBackend.getState(wgTunnel) == Tunnel.State.UP);
        } catch (Throwable e) { ret.put("up", false); }
        call.resolve(ret);
    }

    @PluginMethod
    public void wgConnect(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.isEmpty()) { call.reject("empty"); return; }
        Intent perm = android.net.VpnService.prepare(getContext());
        if (perm != null) { startActivityForResult(call, perm, "wgPermResult"); return; }
        wgDoConnect(call, text);
    }

    @ActivityCallback
    private void wgPermResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_OK) wgDoConnect(call, call.getString("text", ""));
        else call.reject("denied");
    }

    private void wgDoConnect(final PluginCall call, final String text) {
        new Thread(new Runnable() {
            public void run() {
                try {
                    wgInit();
                    Config cfg = Config.parse(new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8)));
                    wgBackend.setState(wgTunnel, Tunnel.State.UP, cfg);
                    JSObject ret = new JSObject();
                    ret.put("up", true);
                    call.resolve(ret);
                } catch (Throwable e) {
                    call.reject("failed: " + e.getMessage());
                }
            }
        }).start();
    }

    @PluginMethod
    public void wgDisconnect(PluginCall call) {
        final PluginCall c = call;
        new Thread(new Runnable() {
            public void run() {
                try {
                    wgInit();
                    wgBackend.setState(wgTunnel, Tunnel.State.DOWN, null);
                    JSObject ret = new JSObject();
                    ret.put("up", false);
                    c.resolve(ret);
                } catch (Throwable e) {
                    c.reject("failed: " + e.getMessage());
                }
            }
        }).start();
    }

    private boolean hasSecure() {
        return getContext().checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    // Reads the phone's Private DNS settings (works without any permission).
    @PluginMethod
    public void dnsStatus(PluginCall call) {
        JSObject r = new JSObject();
        try {
            android.content.ContentResolver cr = getContext().getContentResolver();
            String mode = android.provider.Settings.Global.getString(cr, "private_dns_mode");
            String host = android.provider.Settings.Global.getString(cr, "private_dns_specifier");
            r.put("mode", mode == null ? "" : mode);
            r.put("host", host == null ? "" : host);
            r.put("canWrite", hasSecure());
        } catch (Throwable e) {
            r.put("mode", "");
            r.put("host", "");
            r.put("canWrite", false);
        }
        call.resolve(r);
    }

    // ON: hostname mode + our hostname. OFF: back to Automatic (opportunistic). Needs WRITE_SECURE_SETTINGS.
    @PluginMethod
    public void dnsSet(PluginCall call) {
        String host = call.getString("host", "");
        boolean on = !Boolean.FALSE.equals(call.getBoolean("on", true));
        if (!hasSecure()) { call.reject("no_permission"); return; }
        try {
            android.content.ContentResolver cr = getContext().getContentResolver();
            if (on) {
                if (host == null || host.length() == 0) { call.reject("no_host"); return; }
                android.provider.Settings.Global.putString(cr, "private_dns_specifier", host);
                android.provider.Settings.Global.putString(cr, "private_dns_mode", "hostname");
            } else {
                android.provider.Settings.Global.putString(cr, "private_dns_mode", "opportunistic");
            }
            JSObject r = new JSObject();
            r.put("ok", true);
            call.resolve(r);
        } catch (SecurityException e) {
            call.reject("no_permission");
        } catch (Throwable e) {
            call.reject("failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openDnsSettings(PluginCall call) {
        try {
            Intent i = new Intent("android.settings.WIRELESS_SETTINGS");
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Throwable e) {
            try {
                Intent j = new Intent("android.settings.SETTINGS");
                j.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(j);
                call.resolve();
            } catch (Throwable e2) { call.reject("failed: " + e2.getMessage()); }
        }
    }
}
''')
ma = pkg_dir + '/MainActivity.java'
open(ma, 'w', encoding='utf-8').write('''package com.mahehub.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MaheNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
''')
print('native helper plugin added')

# --- WireGuard tunnel library (one-tap Connect / Disconnect inside the app) ---
gp = 'android/app/build.gradle'
g = open(gp, encoding='utf-8').read()
if 'com.wireguard.android:tunnel' not in g:
    g = g.replace('dependencies {', "dependencies {\n    implementation 'com.wireguard.android:tunnel:1.0.20230706'\n    coreLibraryDesugaring 'com.android.tools:desugar_jdk_libs:2.0.4'", 1)
    if 'coreLibraryDesugaringEnabled' not in g:
        g = g.replace('android {', "android {\n    compileOptions {\n        sourceCompatibility JavaVersion.VERSION_17\n        targetCompatibility JavaVersion.VERSION_17\n        coreLibraryDesugaringEnabled true\n    }", 1)
    open(gp, 'w', encoding='utf-8').write(g)
print('wireguard tunnel dependency added')

# --- Private DNS ON/OFF: WRITE_SECURE_SETTINGS is declared; it is only granted if the customer allows it once (ADB). The app works without it (it opens the system Private DNS screen instead).
mp = 'android/app/src/main/AndroidManifest.xml'
m = open(mp, encoding='utf-8').read()
if 'WRITE_SECURE_SETTINGS' not in m:
    if 'xmlns:tools=' not in m:
        m = m.replace('<manifest xmlns:android="http://schemas.android.com/apk/res/android"', '<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools"', 1)
    m = m.replace('</manifest>', '    <uses-permission android:name="android.permission.WRITE_SECURE_SETTINGS" tools:ignore="ProtectedPermissions" />\n</manifest>', 1)
    open(mp, 'w', encoding='utf-8').write(m)
print('private dns permission declared')
