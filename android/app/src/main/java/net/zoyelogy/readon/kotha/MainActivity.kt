package net.zoyelogy.readon.kotha

import android.Manifest
import android.animation.AnimatorSet
import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.ValueCallback
import android.webkit.WebChromeClient.FileChooserParams
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class MainActivity : android.app.Activity() {
    private lateinit var webView: WebView
    private lateinit var loadingOverlay: FrameLayout
    private lateinit var loadingLogo: ImageView
    private var loadingAnimator: AnimatorSet? = null
    private var firstPageLoaded = false
    private var pendingDownloadId: Long = -1L
    private var pendingInstallUri: Uri? = null
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private val fileChooserRequestCode = 4107
    private val readyHandler = Handler(Looper.getMainLooper())
    private var readyCheckAttempts = 0
    private var readyCheckRunnable: Runnable? = null

    private val downloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (completedId != pendingDownloadId) return
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            val uri = manager.getUriForDownloadedFile(completedId)
            if (uri == null) {
                Toast.makeText(this@MainActivity, "Download failed. Please try again.", Toast.LENGTH_LONG).show()
                return
            }
            installDownloadedApk(uri)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = Color.rgb(14, 101, 69)
        window.navigationBarColor = Color.rgb(16, 23, 19)
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
        requestAppPermissions()

        val root = FrameLayout(this).apply { setBackgroundColor(Color.rgb(245, 250, 246)) }
        webView = WebView(this).apply {
            setBackgroundColor(Color.rgb(245, 250, 246))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = View.OVER_SCROLL_IF_CONTENT_SCROLLS
            setOnTouchListener { touchedView, event ->
                when (event.actionMasked) {
                    android.view.MotionEvent.ACTION_DOWN,
                    android.view.MotionEvent.ACTION_MOVE -> touchedView.parent?.requestDisallowInterceptTouchEvent(true)
                    android.view.MotionEvent.ACTION_UP,
                    android.view.MotionEvent.ACTION_CANCEL -> touchedView.parent?.requestDisallowInterceptTouchEvent(false)
                }
                false
            }
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.loadsImagesAutomatically = true
            settings.blockNetworkImage = false
            settings.setSupportMultipleWindows(false)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) settings.safeBrowsingEnabled = true
            webViewClient = object : WebViewClient() {
                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                    if (firstPageLoaded) showLoading()
                }
                override fun onPageFinished(view: WebView?, url: String?) {
                    firstPageLoaded = true
                    if (url?.startsWith("https://readon.zoyelogy.net/") == true) {
                        view?.evaluateJavascript(
                            "(function(){document.documentElement.classList.add('readon-native-app');var id='readon-android-scroll-fix';if(!document.getElementById(id)){var st=document.createElement('style');st.id=id;st.textContent='html.readon-native-app{display:block!important;height:auto!important;min-height:100%!important;overflow-x:hidden!important;overflow-y:auto!important;touch-action:pan-y!important}html.readon-native-app body{display:flow-root!important;height:auto!important;min-height:100vh!important;margin:0!important;overflow:visible!important;touch-action:pan-y!important;position:static!important}html.readon-native-app body>*{touch-action:pan-y!important}';document.head.appendChild(st);}if(window.__readonAppScriptLoading||window.__READON_NATIVE_APP__)return;window.__readonAppScriptLoading=true;var s=document.createElement('script');s.src='/native-app.js?v=' + Date.now();s.async=true;s.onerror=function(){window.__readonAppScriptLoading=false;};document.head.appendChild(s);})();",
                            null
                        )
                        waitForNativeAppReady()
                    } else {
                        hideLoading()
                    }
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(view: WebView?, filePathCallback: ValueCallback<Array<Uri>>?, fileChooserParams: FileChooserParams?): Boolean {
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = filePathCallback
                    return try {
                        val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "*/*"
                        }
                        intent.addCategory(Intent.CATEGORY_OPENABLE)
                        if (intent.type.isNullOrBlank()) intent.type = "*/*"
                        @Suppress("DEPRECATION")
                        startActivityForResult(Intent.createChooser(intent, "Choose image or video"), fileChooserRequestCode)
                        true
                    } catch (_: Exception) {
                        fileChooserCallback?.onReceiveValue(null)
                        fileChooserCallback = null
                        Toast.makeText(this@MainActivity, "Could not open Gallery. Please try again.", Toast.LENGTH_LONG).show()
                        false
                    }
                }

                override fun onPermissionRequest(request: android.webkit.PermissionRequest) {
                    runOnUiThread {
                        val allowed = request.resources.filter {
                            it == android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE ||
                            it == android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE
                        }.toTypedArray()
                        if (allowed.isNotEmpty()) request.grant(allowed) else request.deny()
                    }
                }
            }
        }

        loadingOverlay = FrameLayout(this).apply {
            setBackgroundColor(Color.rgb(245, 250, 246))
            isClickable = true
            isFocusable = true
        }
        loadingLogo = ImageView(this).apply {
            setImageResource(R.drawable.readon_logo)
            scaleType = ImageView.ScaleType.FIT_CENTER
            contentDescription = "ReadOn"
        }
        val logoSize = (resources.displayMetrics.density * 116).toInt()
        loadingOverlay.addView(loadingLogo, FrameLayout.LayoutParams(logoSize, logoSize, Gravity.CENTER))
        root.addView(webView, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))
        root.addView(loadingOverlay, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))
        setContentView(root)

        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(downloadReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        else @Suppress("DEPRECATION") registerReceiver(downloadReceiver, filter)

        showLoading()
        webView.loadUrl("https://readon.zoyelogy.net/")
        checkForAppUpdate()
    }

    private fun waitForNativeAppReady() {
        readyCheckRunnable?.let { readyHandler.removeCallbacks(it) }
        readyCheckAttempts = 0
        val checker = object : Runnable {
            override fun run() {
                if (!::webView.isInitialized || isFinishing || isDestroyed) return
                webView.evaluateJavascript("document.documentElement.classList.contains('ro-app-ready') || document.documentElement.classList.contains('ro-app-auth-open')") { result ->
                    if (result == "true") {
                        readyCheckRunnable = null
                        hideLoading()
                    } else if (readyCheckAttempts++ < 300) {
                        readyHandler.postDelayed(this, 100)
                    }
                }
            }
        }
        readyCheckRunnable = checker
        readyHandler.postDelayed(checker, 100)
    }

    private fun checkForAppUpdate() {
        thread(name = "readon-update-check") {
            try {
                val connection = (URL("https://api.github.com/repos/mdzahidhasanzoyel-collab/Knowledge-/releases/latest").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 8000
                    readTimeout = 8000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "ReadOn-Android")
                }
                val json = connection.inputStream.bufferedReader().use { it.readText() }
                connection.disconnect()
                val release = JSONObject(json)
                val latestVersion = release.optString("tag_name").removePrefix("v")
                val apkUrl = release.optJSONArray("assets")?.let { assets ->
                    (0 until assets.length()).map { assets.getJSONObject(it) }
                        .firstOrNull { it.optString("name").endsWith(".apk", true) }
                        ?.optString("browser_download_url")
                }.orEmpty()
                val currentVersion = packageManager.getPackageInfo(packageName, 0).versionName.orEmpty()
                if (apkUrl.isNotBlank() && isNewerVersion(latestVersion, currentVersion)) {
                    runOnUiThread { showUpdateDialog(latestVersion, apkUrl, release.optString("body")) }
                }
            } catch (_: Exception) {
                // Update checks are optional; keep the website available when offline or GitHub is unreachable.
            }
        }
    }

    private fun isNewerVersion(latest: String, current: String): Boolean {
        val a = latest.split(".").map { it.toIntOrNull() ?: 0 }
        val b = current.split(".").map { it.toIntOrNull() ?: 0 }
        for (i in 0 until maxOf(a.size, b.size)) {
            val av = a.getOrElse(i) { 0 }
            val bv = b.getOrElse(i) { 0 }
            if (av != bv) return av > bv
        }
        return false
    }

    private fun showUpdateDialog(version: String, apkUrl: String, notes: String) {
        if (isFinishing || isDestroyed) return
        val message = buildString {
            append("A new ReadOn version is available (")
            append(version)
            append(").\n\nUpdate now to get the latest improvements.")
            if (notes.isNotBlank()) append("\n\n").append(notes.take(500))
        }
        AlertDialog.Builder(this)
            .setTitle("ReadOn update available")
            .setMessage(message)
            .setCancelable(true)
            .setPositiveButton("Update now") { _, _ -> downloadUpdate(apkUrl, version) }
            .setNegativeButton("Later", null)
            .show()
    }

    private fun downloadUpdate(apkUrl: String, version: String) {
        try {
            val request = DownloadManager.Request(Uri.parse(apkUrl))
                .setTitle("ReadOn $version")
                .setDescription("Downloading ReadOn update")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "ReadOn-$version.apk")
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(false)
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            pendingDownloadId = manager.enqueue(request)
            Toast.makeText(this, "Update download started.", Toast.LENGTH_SHORT).show()
        } catch (_: Exception) {
            Toast.makeText(this, "Could not start update download.", Toast.LENGTH_LONG).show()
        }
    }

    private fun installDownloadedApk(uri: Uri) {
        if (Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
            pendingInstallUri = uri
            Toast.makeText(this, "Allow ReadOn to install updates. The installer will open when you return.", Toast.LENGTH_LONG).show()
            startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
            return
        }
        pendingInstallUri = null
        try {
            val install = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(install)
        } catch (_: Exception) {
            Toast.makeText(this, "Open the downloaded ReadOn APK from Downloads to install.", Toast.LENGTH_LONG).show()
        }
    }

    private fun showLoading() {
        if (!::loadingOverlay.isInitialized) return
        loadingOverlay.visibility = View.VISIBLE
        loadingAnimator?.cancel()
        loadingLogo.scaleX = 0.9f
        loadingLogo.scaleY = 0.9f
        loadingLogo.alpha = 0.75f
        val scaleX = ObjectAnimator.ofFloat(loadingLogo, View.SCALE_X, 0.9f, 1.07f)
        val scaleY = ObjectAnimator.ofFloat(loadingLogo, View.SCALE_Y, 0.9f, 1.07f)
        val alpha = ObjectAnimator.ofFloat(loadingLogo, View.ALPHA, 0.75f, 1f)
        listOf(scaleX, scaleY, alpha).forEach {
            it.duration = 900
            it.repeatCount = ValueAnimator.INFINITE
            it.repeatMode = ValueAnimator.REVERSE
        }
        loadingAnimator = AnimatorSet().apply {
            playTogether(scaleX, scaleY, alpha)
            start()
        }
    }

    private fun hideLoading() {
        if (!::loadingOverlay.isInitialized) return
        loadingAnimator?.cancel()
        loadingOverlay.visibility = View.GONE
    }

    private fun requestAppPermissions() {
        val permissions = mutableListOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA)
        if (Build.VERSION.SDK_INT >= 33) permissions.add(Manifest.permission.POST_NOTIFICATIONS)
        if (Build.VERSION.SDK_INT >= 23) {
            val missing = permissions.filter {
                ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
            }
            if (missing.isNotEmpty()) ActivityCompat.requestPermissions(this, missing.toTypedArray(), 100)
        }
    }

    @Deprecated("Deprecated in Android API; required for WebView file chooser compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == fileChooserRequestCode) {
            val result = if (resultCode == RESULT_OK) data?.data?.let { arrayOf(it) } else null
            fileChooserCallback?.onReceiveValue(result)
            fileChooserCallback = null
        }
    }

    override fun onResume() {
        super.onResume()
        val uri = pendingInstallUri
        if (uri != null && (Build.VERSION.SDK_INT < 26 || packageManager.canRequestPackageInstalls())) {
            installDownloadedApk(uri)
        }
    }

    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack()
        else super.onBackPressed()
    }

    override fun onDestroy() {
        try { unregisterReceiver(downloadReceiver) } catch (_: Exception) { }
        loadingAnimator?.cancel()
        readyCheckRunnable?.let { readyHandler.removeCallbacks(it) }
        fileChooserCallback?.onReceiveValue(null)
        fileChooserCallback = null
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.destroy()
        }
        super.onDestroy()
    }
}