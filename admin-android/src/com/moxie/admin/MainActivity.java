package com.moxie.admin;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.view.View;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;

import java.util.concurrent.atomic.AtomicInteger;

public class MainActivity extends Activity {
    private static final String ADMIN_HOST = "moxie-api-otep.onrender.com";
    private static final String ADMIN_URL = "https://moxie-api-otep.onrender.com/admin";
    private static final String CHANNEL_ID = "moxie_admin_alerts";
    private static final int REQ_FILE_CHOOSER = 1001;
    private static final int REQ_NOTIF_PERM = 1002;
    private static final AtomicInteger NOTIF_SEQ = new AtomicInteger(100);

    private WebView webView;
    private ProgressBar spinner;
    private CancellationSignal bioCancel;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingTab;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ensureNotificationChannel();
        captureTabExtra(getIntent());

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#111522"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#111522"));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);

        webView.addJavascriptInterface(new AdminNativeBridge(), "MoxieAdminNative");

        spinner = new ProgressBar(this);
        FrameLayout.LayoutParams spParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT
        );
        spParams.gravity = android.view.Gravity.CENTER;

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                spinner.setVisibility(newProgress >= 92 ? View.GONE : View.VISIBLE);
            }

            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams
            ) {
                if (fileCallback != null) {
                    fileCallback.onReceiveValue(null);
                    fileCallback = null;
                }
                fileCallback = filePathCallback;
                Intent intent;
                try {
                    intent = fileChooserParams != null
                            ? fileChooserParams.createIntent()
                            : new Intent(Intent.ACTION_GET_CONTENT).setType("*/*");
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(intent, REQ_FILE_CHOOSER);
                    return true;
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if (host != null && host.equalsIgnoreCase(ADMIN_HOST)) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {}
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                flushPendingTab();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) return;
                String html = "<!doctype html><html><body style='margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#111522;color:#dce3ef;font-family:sans-serif;text-align:center;padding:24px'>"
                        + "<div><h2 style='margin:0 0 8px'>Connecting to Moxie Admin…</h2>"
                        + "<p style='color:#98a9c4;font-size:14px;line-height:1.5'>The free server may be waking up (~30s). Tap below to retry.</p>"
                        + "<button onclick=\"location.href='" + ADMIN_URL + "'\" style='margin-top:12px;padding:12px 24px;border-radius:999px;border:0;background:#dce3ef;color:#111522;font-weight:700;font-size:14px'>Retry</button></div></body></html>";
                view.loadDataWithBaseURL(ADMIN_URL, html, "text/html", "UTF-8", null);
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String ua, String cd, String mime, long len) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {}
            }
        });

        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));
        root.addView(spinner, spParams);
        setContentView(root);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(ADMIN_URL);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureTabExtra(intent);
        flushPendingTab();
    }

    private void captureTabExtra(Intent intent) {
        if (intent == null) return;
        String t = intent.getStringExtra("moxie_tab");
        if (t != null && t.matches("[a-z]+")) {
            pendingTab = t;
        }
    }

    private void flushPendingTab() {
        if (pendingTab == null || webView == null) return;
        final String tab = pendingTab;
        pendingTab = null;
        webView.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.evaluateJavascript(
                            "window.__moxieAdminOpenTab && window.__moxieAdminOpenTab(" + jsQuote(tab) + ")",
                            null
                    );
                }
            }
        }, 350);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER && fileCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    int n = data.getClipData().getItemCount();
                    results = new Uri[n];
                    for (int i = 0; i < n; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{ data.getData() };
                }
            }
            fileCallback.onReceiveValue(results);
            fileCallback = null;
        }
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "Moxie Admin Alerts",
                    NotificationManager.IMPORTANCE_DEFAULT
            );
            ch.setDescription("New Guide applications, verification replies, support tickets, and reports");
            nm.createNotificationChannel(ch);
        }
    }

    private boolean isTrustedPage() {
        if (webView == null) return false;
        String url = webView.getUrl();
        if (url == null) return false;
        try {
            Uri uri = Uri.parse(url);
            return "https".equalsIgnoreCase(uri.getScheme())
                    && ADMIN_HOST.equalsIgnoreCase(uri.getHost());
        } catch (Exception ignored) {
            return false;
        }
    }

    private static String jsQuote(String s) {
        if (s == null) return "''";
        return "'" + s
                .replace("\\", "\\\\")
                .replace("'", "\\'")
                .replace("\n", " ")
                .replace("\r", " ") + "'";
    }

    private void notifyBioResult(final boolean ok, final String message) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.evaluateJavascript(
                            "window.__moxieAdminBioResult && window.__moxieAdminBioResult("
                                    + ok + ", " + jsQuote(message) + ")",
                            null
                    );
                }
            }
        });
    }

    private String biometricStatus() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            return "unavailable";
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                BiometricManager bm = getSystemService(BiometricManager.class);
                if (bm == null) return "unavailable";
                int code = bm.canAuthenticate(
                        BiometricManager.Authenticators.BIOMETRIC_STRONG
                                | BiometricManager.Authenticators.BIOMETRIC_WEAK
                );
                if (code == BiometricManager.BIOMETRIC_SUCCESS) return "ready";
                if (code == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) return "not_enrolled";
                if (code == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE) return "no_hardware";
                return "unavailable";
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                BiometricManager bm = getSystemService(BiometricManager.class);
                if (bm == null) return "unavailable";
                int code = bm.canAuthenticate();
                if (code == BiometricManager.BIOMETRIC_SUCCESS) return "ready";
                if (code == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) return "not_enrolled";
                if (code == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE) return "no_hardware";
                return "unavailable";
            }
            return getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
                    ? "ready"
                    : "no_hardware";
        } catch (Exception ignored) {
            return "unavailable";
        }
    }

    private class AdminNativeBridge {
        @JavascriptInterface
        public boolean hasFingerprint() {
            return "ready".equals(biometricStatus());
        }

        @JavascriptInterface
        public String getBiometricStatus() {
            return biometricStatus();
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            if (Build.VERSION.SDK_INT >= 33) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                                != PackageManager.PERMISSION_GRANTED) {
                            requestPermissions(
                                    new String[]{ Manifest.permission.POST_NOTIFICATIONS },
                                    REQ_NOTIF_PERM
                            );
                        }
                    }
                });
            }
        }

        @JavascriptInterface
        public void showNotification(final String title, final String body, final String tab) {
            if (!isTrustedPage()) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (Build.VERSION.SDK_INT >= 33
                            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                            != PackageManager.PERMISSION_GRANTED) {
                        return;
                    }
                    ensureNotificationChannel();
                    NotificationManager nm = getSystemService(NotificationManager.class);
                    if (nm == null) return;
                    Intent open = new Intent(MainActivity.this, MainActivity.class);
                    open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    if (tab != null && tab.matches("[a-z]+")) {
                        open.putExtra("moxie_tab", tab);
                    }
                    int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        piFlags |= PendingIntent.FLAG_IMMUTABLE;
                    }
                    PendingIntent pi = PendingIntent.getActivity(MainActivity.this, NOTIF_SEQ.get(), open, piFlags);
                    Notification.Builder nb = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                            ? new Notification.Builder(MainActivity.this, CHANNEL_ID)
                            : new Notification.Builder(MainActivity.this);
                    nb.setSmallIcon(R.mipmap.ic_launcher)
                            .setContentTitle(title != null ? title : "Moxie Admin")
                            .setContentText(body != null ? body : "")
                            .setAutoCancel(true)
                            .setContentIntent(pi);
                    nm.notify(NOTIF_SEQ.incrementAndGet(), nb.build());
                }
            });
        }

        @JavascriptInterface
        public void promptFingerprint() {
            if (webView == null) return;
            webView.postDelayed(new Runnable() {
                @Override
                public void run() {
                    if (isFinishing() || isDestroyed() || webView == null) return;
                    if (!isTrustedPage()) {
                        notifyBioResult(false, "Biometrics unavailable on this page.");
                        return;
                    }
                    String status = biometricStatus();
                    if (!"ready".equals(status) || Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
                        String msg = "not_enrolled".equals(status)
                                ? "No fingerprint enrolled in Android Settings."
                                : "Biometric unlock is unavailable on this device.";
                        notifyBioResult(false, msg);
                        return;
                    }
                    try {
                        if (bioCancel != null && !bioCancel.isCanceled()) {
                            bioCancel.cancel();
                        }
                        bioCancel = new CancellationSignal();
                        BiometricPrompt.Builder builder = new BiometricPrompt.Builder(MainActivity.this)
                                .setTitle("Unlock Moxie Admin")
                                .setSubtitle("Confirm your fingerprint to continue")
                                .setNegativeButton("Use passcode", getMainExecutor(), new DialogInterface.OnClickListener() {
                                    @Override
                                    public void onClick(DialogInterface dialog, int which) {
                                        notifyBioResult(false, "");
                                    }
                                });
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                            builder.setAllowedAuthenticators(
                                    BiometricManager.Authenticators.BIOMETRIC_STRONG
                                            | BiometricManager.Authenticators.BIOMETRIC_WEAK
                            );
                        }
                        BiometricPrompt prompt = builder.build();
                        prompt.authenticate(bioCancel, getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                                notifyBioResult(true, "");
                            }

                            @Override
                            public void onAuthenticationError(int errorCode, CharSequence errString) {
                                boolean cancelled = errorCode == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED
                                        || errorCode == BiometricPrompt.BIOMETRIC_ERROR_CANCELED;
                                notifyBioResult(false, cancelled ? "" : (errString != null ? errString.toString() : "Biometric error"));
                            }

                            @Override
                            public void onAuthenticationFailed() {
                                // Keep prompt open for retry
                            }
                        });
                    } catch (Exception ex) {
                        notifyBioResult(false, "Could not start fingerprint prompt.");
                    }
                }
            }, 260);
        }
    }

    @Override
    protected void onPause() {
        if (bioCancel != null && !bioCancel.isCanceled()) {
            bioCancel.cancel();
        }
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
