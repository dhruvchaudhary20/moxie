package com.moxie.admin;

import android.app.Activity;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.fingerprint.FingerprintManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.view.View;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;

public class MainActivity extends Activity {
    private static final String ADMIN_URL = "https://moxie-api-otep.onrender.com/admin";
    private WebView webView;
    private ProgressBar spinner;
    private CancellationSignal bioCancel;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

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
        settings.setAllowContentAccess(false);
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
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                if (host != null && host.equalsIgnoreCase("moxie-api-otep.onrender.com")) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {}
                return true;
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

    private void notifyBioResult(final boolean ok) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.evaluateJavascript(
                            "window.__moxieAdminBioResult && window.__moxieAdminBioResult(" + ok + ")",
                            null
                    );
                }
            }
        });
    }

    @SuppressWarnings("deprecation")
    private boolean canUseFingerprint() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            return false;
        }
        try {
            if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)) {
                return false;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                BiometricManager bm = getSystemService(BiometricManager.class);
                if (bm == null) return false;
                return bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                        == BiometricManager.BIOMETRIC_SUCCESS;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                BiometricManager bm = getSystemService(BiometricManager.class);
                if (bm == null) return false;
                return bm.canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS;
            }
            FingerprintManager fm = getSystemService(FingerprintManager.class);
            return fm != null && fm.isHardwareDetected() && fm.hasEnrolledFingerprints();
        } catch (Exception ignored) {
            return false;
        }
    }

    private class AdminNativeBridge {
        @JavascriptInterface
        public boolean hasFingerprint() {
            return canUseFingerprint();
        }

        @JavascriptInterface
        public void promptFingerprint() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (webView == null) return;
                    String url = webView.getUrl();
                    if (url == null || !url.startsWith(ADMIN_URL)) {
                        notifyBioResult(false);
                        return;
                    }
                    if (!canUseFingerprint() || Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
                        notifyBioResult(false);
                        return;
                    }
                    try {
                        if (bioCancel != null && !bioCancel.isCanceled()) {
                            bioCancel.cancel();
                        }
                        bioCancel = new CancellationSignal();
                        BiometricPrompt prompt = new BiometricPrompt.Builder(MainActivity.this)
                                .setTitle("Unlock Moxie Admin")
                                .setSubtitle("Confirm your fingerprint to continue")
                                .setNegativeButton("Use passcode", getMainExecutor(), new DialogInterface.OnClickListener() {
                                    @Override
                                    public void onClick(DialogInterface dialog, int which) {
                                        notifyBioResult(false);
                                    }
                                })
                                .build();
                        prompt.authenticate(bioCancel, getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                                notifyBioResult(true);
                            }

                            @Override
                            public void onAuthenticationError(int errorCode, CharSequence errString) {
                                notifyBioResult(false);
                            }

                            @Override
                            public void onAuthenticationFailed() {
                                // Keep prompt open for retry
                            }
                        });
                    } catch (Exception ignored) {
                        notifyBioResult(false);
                    }
                }
            });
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
