package com.melka.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

/**
 * ملکا — اپلیکیشن اندروید اکوسیستم هوشمند ملک ایران
 * ------------------------------------------------------
 * DIR-APK-MELKA-001 (گام دوم مالک · ۲ دی ۱۴۰۵):
 * پوستهٔ WebView بومی (بدون وابستگی — جاوا خالص + Android Framework) که
 * داشبورد ملکا را در WebView امن باز می‌کند.
 *
 * · نشانی سرور: پیش‌فرض لینک زندهٔ پیش‌نمایش؛ از صفحهٔ خطا قابل تغییر است
 *   (SharedPreferences) — اگر لینک عوض شد، مالک همان‌جا نشانی تازه می‌گذارد.
 * · خطای شبکه: صفحهٔ راهنمای فارسی + «تلاش مجدد» (هم‌راستای DIR-CSS-RESILIENCE-001
 *   که در خودِ وب‌اپ، مقاومت استایل‌شیت را تضمین می‌کند).
 * · کشِ وب فعال (SW خود اپ چانک‌ها را پایدار نگه می‌دارد) → کارکرد آفلاین‌پذیر.
 * · دانلود (APK/خروجی‌ها) با DownloadManager سیستم.
 * · انتخاب فایل برای فایل‌یابی (onShowFileChooser).
 * · پول‌تو-رفرش دستی هنگام بودن در بالای صفحه.
 * · مالک و برنامه‌نویس و طراح: سید نعمت اله سیدی
 */
public class MainActivity extends Activity {

    /** نشانی پیش‌فرض سرور ملکا (لینک زندهٔ پیش‌نمایش مالک) */
    private static final String DEFAULT_URL =
            "https://preview-chat-35e0018b-b9e9-411f-88d7-f1f774acfff0.space-z.ai/";
    private static final String PREFS = "melka_prefs";
    private static final String KEY_URL = "server_url";
    private static final int REQ_FILE_CHOOSER = 51001;

    private WebView webView;
    private ProgressBar topProgress;
    private LinearLayout errorOverlay;
    private TextView pullHint;
    private FrameLayout rootLayout;
    private ValueCallback<Uri[]> filePathCallback;
    private String pendingDownloadUrl;
    private float touchStartY = -1f;
    private float pullDistance = 0f;
    private static final float PULL_THRESHOLD_DP = 90f;
    private boolean pageLoading = false;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.parseColor("#142122"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#142122"));
        rootLayout.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(true);
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);
        ws.setSupportZoom(false);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        ws.setTextZoom(100);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new MelkaWebViewClient());
        webView.setWebChromeClient(new MelkaChromeClient());
        webView.setDownloadListener(new MelkaDownloadListener());
        attachPullToRefresh();

        topProgress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        topProgress.getProgressDrawable().setColorFilter(Color.parseColor("#46CCC2"),
                android.graphics.PorterDuff.Mode.SRC_IN);
        FrameLayout.LayoutParams pp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(4), Gravity.TOP);
        rootLayout.addView(topProgress, pp);
        topProgress.setVisibility(View.GONE);

        buildErrorOverlay();
        setContentView(rootLayout);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            loadHome();
        }
    }

    private String serverUrl() {
        String u = getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_URL, null);
        return (u == null || u.trim().isEmpty()) ? DEFAULT_URL : u.trim();
    }

    private void loadHome() {
        String u = serverUrl();
        if (!u.startsWith("http")) u = "https://" + u;
        if (!u.endsWith("/") && u.indexOf('/', 8) < 0) u = u + "/";
        errorOverlay.setVisibility(View.GONE);
        pageLoading = true;
        webView.loadUrl(u);
    }

    // ═══════════ WebView Client — خطا و ناوبری ═══════════

    private class MelkaWebViewClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme() == null ? "" : uri.getScheme();
            if (scheme.equals("mailto") || scheme.equals("tel") || scheme.equals("sms")) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }
            return false; // همهٔ لینک‌های http(s) در همان WebView
        }

        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
            pageLoading = true;
            errorOverlay.setVisibility(View.GONE);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            pageLoading = false;
            topProgress.setVisibility(View.GONE);
            topProgress.setProgress(100);
            pullHint.setVisibility(View.GONE);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            // فقط خطای فریم اصلی → صفحهٔ راهنما؛ خطای زیرمنبع (css/js) را خود وب‌اپ
            // مدیریت می‌کند (DIR-CSS-RESILIENCE-001: watchdog + کش SW)
            if (request.isForMainFrame()) {
                showError();
            }
        }
    }

    private class MelkaChromeClient extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView view, int newProgress) {
            if (newProgress < 100) {
                topProgress.setVisibility(View.VISIBLE);
                topProgress.setProgress(newProgress);
            }
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
            cb.invoke(origin, false, false); // موقعیت مکانی غیرفعال (حریم خصوصی)
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (filePathCallback != null) filePathCallback.onReceiveValue(null);
            filePathCallback = cb;
            try {
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                startActivityForResult(Intent.createChooser(i, "انتخاب فایل"), REQ_FILE_CHOOSER);
            } catch (Exception e) {
                filePathCallback = null;
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER) {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                results = new Uri[]{data.getData()};
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        } else {
            super.onActivityResult(requestCode, resultCode, data);
        }
    }

    // ═══════════ دانلود (APK و خروجی‌ها) ═══════════

    private class MelkaDownloadListener implements DownloadListener {
        @Override
        public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                    String mimetype, long contentLength) {
            try {
                DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                String name = "melka-download";
                try {
                    String cd = contentDisposition;
                    if (cd != null && cd.contains("filename=")) {
                        name = cd.substring(cd.lastIndexOf("filename=") + 9).replace("\"", "").replace(";", "").trim();
                    } else {
                        String path = Uri.parse(url).getPath();
                        if (path != null && path.lastIndexOf('/') >= 0 && path.length() > 1) {
                            name = path.substring(path.lastIndexOf('/') + 1);
                        }
                    }
                } catch (Exception ignored) {
                }
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) {
                    dm.enqueue(req);
                    Toast.makeText(MainActivity.this, R.string.downloading, Toast.LENGTH_SHORT).show();
                }
            } catch (Exception e) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                }
            }
        }
    }

    // ═══════════ صفحهٔ خطا — فارسی، برند فیروزه ═══════════

    private void buildErrorOverlay() {
        errorOverlay = new LinearLayout(this);
        errorOverlay.setOrientation(LinearLayout.VERTICAL);
        errorOverlay.setGravity(Gravity.CENTER);
        errorOverlay.setPadding(dp(28), dp(28), dp(28), dp(28));
        errorOverlay.setBackgroundColor(Color.parseColor("#142122"));
        errorOverlay.setVisibility(View.GONE);

        GradientDrawable logoBg = new GradientDrawable();
        logoBg.setShape(GradientDrawable.RECTANGLE);
        logoBg.setCornerRadius(dp(16));
        logoBg.setColors(new int[]{0xFF0D9488, 0xFF14B8A6, 0xFF06B6D4});
        logoBg.setOrientation(GradientDrawable.Orientation.TL_BR);
        LinearLayout logoBox = new LinearLayout(this);
        logoBox.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams lb = new LinearLayout.LayoutParams(dp(56), dp(56));
        lb.bottomMargin = dp(16);
        logoBox.setLayoutParams(lb);
        logoBox.setBackground(logoBg);
        TextView logoGlyph = new TextView(this);
        logoGlyph.setText("⌂");
        logoGlyph.setTextSize(30);
        logoGlyph.setTextColor(Color.WHITE);
        logoGlyph.setGravity(Gravity.CENTER);
        logoBox.addView(logoGlyph);
        errorOverlay.addView(logoBox);

        TextView title = new TextView(this);
        title.setText(R.string.err_title);
        title.setTextSize(18);
        title.setTypeface(Typeface.DEFAULT_BOLD, Typeface.BOLD);
        title.setTextColor(Color.parseColor("#46CCC2"));
        title.setGravity(Gravity.CENTER);
        errorOverlay.addView(title);

        TextView hint = new TextView(this);
        hint.setText(R.string.err_hint);
        hint.setTextSize(14);
        hint.setTextColor(Color.parseColor("#8B9898"));
        hint.setGravity(Gravity.CENTER);
        hint.setLineSpacing(dp(3), 1f);
        LinearLayout.LayoutParams hp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hp.topMargin = dp(8);
        hp.bottomMargin = dp(20);
        hint.setLayoutParams(hp);
        errorOverlay.addView(hint);

        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setShape(GradientDrawable.RECTANGLE);
        btnBg.setCornerRadius(dp(12));
        btnBg.setColor(Color.parseColor("#46CCC2"));
        android.widget.Button retry = new android.widget.Button(this);
        retry.setText(R.string.btn_retry);
        retry.setTextColor(Color.parseColor("#012525"));
        retry.setTextSize(16);
        retry.setTypeface(Typeface.DEFAULT_BOLD, Typeface.BOLD);
        retry.setBackground(btnBg);
        retry.setPadding(dp(34), dp(12), dp(34), dp(12));
        retry.setOnClickListener(v -> loadHome());
        errorOverlay.addView(retry);

        android.widget.Button changeUrl = new android.widget.Button(this);
        changeUrl.setText(R.string.btn_change_url);
        changeUrl.setTextColor(Color.parseColor("#8B9898"));
        changeUrl.setTextSize(14);
        changeUrl.setBackground(null);
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        cp.topMargin = dp(6);
        changeUrl.setLayoutParams(cp);
        changeUrl.setOnClickListener(v -> showUrlDialog());
        errorOverlay.addView(changeUrl);

        TextView credit = new TextView(this);
        credit.setText(R.string.owner_credit);
        credit.setTextSize(11);
        credit.setTextColor(Color.parseColor("#4E5E5F"));
        credit.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams crp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        crp.topMargin = dp(28);
        credit.setLayoutParams(crp);
        errorOverlay.addView(credit);

        rootLayout.addView(errorOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void showError() {
        errorOverlay.setVisibility(View.VISIBLE);
        topProgress.setVisibility(View.GONE);
    }

    private void showUrlDialog() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(8), dp(8), dp(8), dp(8));
        final EditText input = new EditText(this);
        input.setText(serverUrl());
        input.setHint(R.string.url_dialog_hint);
        input.setImeOptions(EditorInfo.IME_ACTION_DONE);
        input.setInputType(android.text.InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine();
        input.setTextDirection(View.TEXT_DIRECTION_LTR);
        input.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        box.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        new AlertDialog.Builder(this)
                .setTitle(R.string.url_dialog_title)
                .setView(box)
                .setPositiveButton(R.string.url_dialog_ok, (d, w) -> {
                    String u = input.getText().toString().trim();
                    if (!u.isEmpty()) {
                        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_URL, u).apply();
                        loadHome();
                    }
                })
                .setNegativeButton(R.string.url_dialog_cancel, null)
                .show();
    }

    // ═══════════ پول‌تو-رفرش ساده ═══════════

    private void attachPullToRefresh() {
        pullHint = new TextView(this);
        pullHint.setText(R.string.pull_refresh);
        pullHint.setTextSize(12);
        pullHint.setTextColor(Color.parseColor("#8B9898"));
        pullHint.setGravity(Gravity.CENTER);
        pullHint.setVisibility(View.GONE);
        FrameLayout.LayoutParams php = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP);
        php.topMargin = dp(72);
        rootLayout.addView(pullHint, php);

        webView.setOnTouchListener((v, ev) -> {
            switch (ev.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    touchStartY = ev.getY();
                    pullDistance = 0f;
                    return false;
                case MotionEvent.ACTION_MOVE:
                    if (touchStartY >= 0 && webView.getScrollY() == 0 && !pageLoading) {
                        pullDistance = ev.getY() - touchStartY;
                        if (pullDistance > dp(30)) {
                            pullHint.setVisibility(View.VISIBLE);
                            pullHint.setAlpha(Math.min(1f, pullDistance / dp(120)));
                        }
                    }
                    return false;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (pullDistance > PULL_THRESHOLD_DP && webView.getScrollY() == 0) {
                        pullHint.setVisibility(View.GONE);
                        loadHome();
                    } else {
                        pullHint.setVisibility(View.GONE);
                    }
                    touchStartY = -1f;
                    pullDistance = 0f;
                    return false;
                default:
                    return false;
            }
        });
    }

    // ═══════════ چرخهٔ حیات ═══════════

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
    }

    @Override
    protected void onDestroy() {
        webView.destroy();
        super.onDestroy();
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
