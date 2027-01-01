package net.zoyelogy.readon.kotha

import android.Manifest
import android.animation.AnimatorSet
import android.animation.ObjectAnimator
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : android.app.Activity() {
    private lateinit var webView: WebView
    private lateinit var root: FrameLayout
    private lateinit var loadingOverlay: FrameLayout
    private lateinit var loadingLogo: ImageView
    private var loadingAnimator: AnimatorSet? = null
    private var firstPageLoaded = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.rgb(14, 101, 69)
        window.navigationBarColor = Color.rgb(16, 23, 19)
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)

        requestAppPermissions()

        root = FrameLayout(this).apply {
            setBackgroundColor(Color.rgb(245, 250, 246))
        }
        webView = WebView(this).apply {
            setBackgroundColor(Color.rgb(245, 250, 246))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.loadsImagesAutomatically = true
            settings.blockNetworkImage = false
            settings.setSupportMultipleWindows(false)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                settings.safeBrowsingEnabled = true
            }
            webViewClient = object : WebViewClient() {
                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                    if (firstPageLoaded) showLoading()
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    firstPageLoaded = true
                    hideLoading()
                }
            }
            webChromeClient = object : WebChromeClient() {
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

        // Keep the website below the Android status bar and above the navigation bar.
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(0, bars.top, 0, bars.bottom)
            insets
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
        showLoading()
        webView.loadUrl("https://readon.zoyelogy.net/")
    }

    private fun showLoading() {
        if (!::loadingOverlay.isInitialized) return
        loadingOverlay.visibility = View.VISIBLE
        loadingAnimator?.cancel()
        loadingLogo.scaleX = 0.88f
        loadingLogo.scaleY = 0.88f
        loadingLogo.alpha = 0.72f
        val scaleX = ObjectAnimator.ofFloat(loadingLogo, View.SCALE_X, 0.88f, 1.08f, 0.88f)
        val scaleY = ObjectAnimator.ofFloat(loadingLogo, View.SCALE_Y, 0.88f, 1.08f, 0.88f)
        val alpha = ObjectAnimator.ofFloat(loadingLogo, View.ALPHA, 0.72f, 1f, 0.72f)
        loadingAnimator = AnimatorSet().apply {
            playTogether(scaleX, scaleY, alpha)
            duration = 1150
            start()
        }
        loadingAnimator?.let { it.start(); it.doOnRepeatCompat() }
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

    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack()
        else super.onBackPressed()
    }

    override fun onDestroy() {
        loadingAnimator?.cancel()
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.destroy()
        }
        super.onDestroy()
    }
}

private fun AnimatorSet.doOnRepeatCompat() {
    // The pulsing animation is restarted on every page-load event.
}