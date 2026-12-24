package ru.importcrm.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Message
import android.provider.MediaStore
import android.view.View
import android.webkit.WebChromeClient.FileChooserParams
import androidx.core.content.FileProvider
import java.io.File
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.isVisible
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : AppCompatActivity() {
    private lateinit var webView: NestedScrollWebView
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var errorView: View
    private lateinit var errorText: TextView
    private lateinit var retryButton: Button

    private lateinit var webAppBridge: WebAppBridge
    private val staticAssetCache by lazy { StaticAssetCache(applicationContext) }
    private var safeBottomCssPx = 0f

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var cameraOutputUri: Uri? = null
    private var awaitingCameraPermission = false

    private val backPressedCallback = object : OnBackPressedCallback(false) {
        override fun handleOnBackPressed() {
            if (webView.canGoBack()) {
                webView.goBack()
            } else {
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
            }
        }
    }

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) {
                registerFcmToken()
            }
        }

    private val cameraPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (!awaitingCameraPermission) return@registerForActivityResult
            awaitingCameraPermission = false
            if (granted && openCamera()) return@registerForActivityResult
            openImagePicker()
        }

    private val cameraLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = filePathCallback
            filePathCallback = null
            val uri = cameraOutputUri
            cameraOutputUri = null
            if (callback == null) return@registerForActivityResult
            if (result.resultCode == RESULT_OK && uri != null) {
                grantChosenUris(arrayOf(uri))
                callback.onReceiveValue(arrayOf(uri))
            } else {
                callback.onReceiveValue(null)
            }
        }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = filePathCallback ?: return@registerForActivityResult
            filePathCallback = null

            val uris = ChooserResults.uris(result.resultCode, result.data)
            if (uris != null) grantChosenUris(uris)
            callback.onReceiveValue(uris)
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)
        swipeRefresh = findViewById(R.id.swipeRefresh)
        errorView = findViewById(R.id.errorView)
        errorText = findViewById(R.id.errorText)
        retryButton = findViewById(R.id.retryButton)

        webAppBridge = WebAppBridge(
            onRefreshPolicyChanged = { runOnUiThread { updateSwipeRefreshState() } },
            onTasksChanged = {
                TodayWidgetProvider.refresh(applicationContext)
                CalendarWidgetProvider.refresh(applicationContext)
            },
        )
        webAppBridge.onDataDownload = { dataUrl ->
            runOnUiThread { saveDataDownload(dataUrl) }
        }
        webView.allowPullToRefresh = { webAppBridge.canPullToRefresh() }
        (webView.parent as? android.view.View)?.isNestedScrollingEnabled = true
        webView.addJavascriptInterface(webAppBridge, "ImportCrmAndroid")

        applyWindowInsets()
        configureWebView()
        configureSwipeRefresh()
        retryButton.setOnClickListener { reloadSite() }

        onBackPressedDispatcher.addCallback(this, backPressedCallback)

        requestNotificationPermission()
        registerFcmToken()

        val openedFromWidget = !intent?.getStringExtra(EXTRA_TARGET_URL).isNullOrBlank()
        if (savedInstanceState != null && !openedFromWidget) {
            webView.restoreState(savedInstanceState)
        } else {
            openInitialUrl(intent)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        openInitialUrl(intent)
    }

    override fun onResume() {
        super.onResume()
        PushRegistrar.syncIfLoggedIn(this)
        TodayWidgetProvider.refresh(this)
        CalendarWidgetProvider.refresh(this)
        injectScrollTracker()
    }

    override fun onPause() {
        TodayWidgetProvider.refresh(this)
        CalendarWidgetProvider.refresh(this)
        super.onPause()
    }

    private fun applyWindowInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(swipeRefresh) { view, windowInsets ->
            val insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
            )
            val density = resources.displayMetrics.density.coerceAtLeast(1f)
            safeBottomCssPx = insets.bottom / density
            view.setPadding(insets.left, insets.top, insets.right, 0)
            publishSafeArea()
            syncSystemBarIcons()
            WindowInsetsCompat.CONSUMED
        }
        ViewCompat.requestApplyInsets(swipeRefresh)
    }

    private fun publishSafeArea() {
        if (!::webView.isInitialized) return
        val bottom = safeBottomCssPx
        val script = """
            (function(){
              var bottom = $bottom;
              var root = document.documentElement;
              root.style.setProperty('--android-safe-top', '0px');
              root.style.setProperty('--android-safe-bottom', bottom + 'px');
              var header = document.querySelector('header');
              if (header) {
                header.style.paddingTop = '0px';
                header.style.height = '';
                header.style.minHeight = '';
              }
              var nav = document.querySelector('nav[aria-label="Основная навигация"]');
              if (!nav) return;
              var navPad = parseFloat(getComputedStyle(nav).paddingBottom) || 0;
              if (navPad + 1 < bottom) nav.style.paddingBottom = bottom + 'px';
              var shell = nav.parentElement;
              if (!shell) return;
              var shellPad = parseFloat(getComputedStyle(shell).paddingBottom) || 0;
              if (shellPad + 1 < 56 + bottom) {
                shell.style.paddingBottom = 'calc(3.5rem + ' + bottom + 'px)';
              }
            })();
        """.trimIndent()
        webView.post { webView.evaluateJavascript(script, null) }
    }

    private fun syncSystemBarIcons() {
        if (!::webView.isInitialized) return
        webView.post {
            webView.evaluateJavascript(
                "(function(){return document.documentElement.classList.contains('dark');})()",
            ) { raw ->
                val dark = raw == "true"
                val controller = WindowInsetsControllerCompat(window, webView)
                controller.isAppearanceLightStatusBars = !dark
                controller.isAppearanceLightNavigationBars = !dark
                swipeRefresh.setBackgroundColor(if (dark) 0xFF0C0A09.toInt() else 0xFFFFFFFF.toInt())
            }
        }
    }

    private fun configureSwipeRefresh() {
        swipeRefresh.setColorSchemeResources(R.color.brand)
        swipeRefresh.isEnabled = false
        swipeRefresh.setOnRefreshListener {
            if (webAppBridge.canPullToRefresh()) {
                webView.reload()
            } else {
                swipeRefresh.isRefreshing = false
            }
        }
        swipeRefresh.setOnChildScrollUpCallback { _, _ ->
            !webAppBridge.canPullToRefresh()
        }
    }

    private fun updateSwipeRefreshState() {
        swipeRefresh.isEnabled = webAppBridge.canPullToRefresh()
        if (!webAppBridge.canPullToRefresh()) {
            swipeRefresh.isRefreshing = false
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        webView.overScrollMode = View.OVER_SCROLL_NEVER
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null)

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = if (isOnline()) {
                WebSettings.LOAD_DEFAULT
            } else {
                WebSettings.LOAD_CACHE_ELSE_NETWORK
            }
            loadsImagesAutomatically = true
            useWideViewPort = true
            loadWithOverviewMode = true
            builtInZoomControls = false
            displayZoomControls = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = userAgentString + AppConfig.USER_AGENT_SUFFIX
            setSupportMultipleWindows(true)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                // Проверка Safe Browsing перед каждым переходом добавляет секунды.
                // Приложение открывает только свой сайт.
                safeBrowsingEnabled = false
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest,
            ): WebResourceResponse? {
                return staticAssetCache.intercept(request)
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (AppDownloads.shouldHandle(uri)) {
                    startAppDownload(uri.toString(), webView.settings.userAgentString, null, null)
                    return true
                }
                if (AppDownloads.isFirstParty(uri)) {
                    return false
                }
                openExternalUrl(uri.toString())
                return true
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                swipeRefresh.isRefreshing = false
                updateBackNavigationState()
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                updateBackNavigationState()
            }

            override fun onPageFinished(view: WebView, url: String?) {
                swipeRefresh.isRefreshing = false
                errorView.isVisible = false
                webView.isVisible = true
                updateBackNavigationState()
                injectScrollTracker()
                publishSafeArea()
                syncSystemBarIcons()
                PushRegistrar.syncIfLoggedIn(this@MainActivity)
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError,
            ) {
                if (!request.isForMainFrame) {
                    return
                }
                // Next.js отменяет полную загрузку и открывает страницу сам.
                // WebView сообщает об этом как об ошибке, хотя экран уже открывается.
                val reason = error.description?.toString().orEmpty()
                if (reason.contains("ERR_ABORTED", ignoreCase = true)) {
                    return
                }
                showError(getString(R.string.error_loading))
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            startAppDownload(url, userAgent, contentDisposition, mimeType)
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(
                view: WebView,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message,
            ): Boolean {
                if (!isUserGesture) return false
                val popup = WebView(this@MainActivity)
                popup.settings.javaScriptEnabled = true
                popup.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        popupView: WebView,
                        request: WebResourceRequest,
                    ): Boolean {
                        val uri = request.url
                        when {
                            AppDownloads.shouldHandle(uri) ->
                                startAppDownload(uri.toString(), webView.settings.userAgentString, null, null)
                            AppDownloads.isFirstParty(uri) -> webView.loadUrl(uri.toString())
                            else -> openExternalUrl(uri.toString())
                        }
                        popupView.post { popupView.destroy() }
                        return true
                    }
                }
                popup.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
                    startAppDownload(url, userAgent, contentDisposition, mimeType)
                    popup.post { popup.destroy() }
                }
                val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
                transport.webView = popup
                resultMsg.sendToTarget()
                return true
            }

            override fun onConsoleMessage(message: android.webkit.ConsoleMessage): Boolean {
                if (message.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR) {
                    android.util.Log.e("ImportCRM-WebView", "${message.sourceId()}:${message.lineNumber()} ${message.message()}")
                }
                return super.onConsoleMessage(message)
            }

            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams,
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback

                val acceptTypes = fileChooserParams.acceptTypes
                    ?.flatMap { it.split(",") }
                    ?.map { it.trim().lowercase() }
                    ?.filter { it.isNotEmpty() }
                    .orEmpty()

                val wantsVideo = acceptTypes.any { type ->
                    type.startsWith("video/") || type == "video/*" || type.contains("video")
                }
                val wantsImage = acceptTypes.any { type ->
                    type.startsWith("image/") || type == "image/*" || type == ".jpg" || type == ".jpeg" || type == ".png" || type == ".webp" || type == ".gif"
                }

                val capturePhoto = fileChooserParams.isCaptureEnabled && wantsImage && !wantsVideo
                if (capturePhoto) {
                    val granted = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.CAMERA,
                    ) == PackageManager.PERMISSION_GRANTED
                    if (granted) {
                        if (!openCamera()) openImagePicker()
                    } else {
                        awaitingCameraPermission = true
                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                    }
                    return true
                }

                launchChooser(
                    buildFilePickerIntent(
                        acceptTypes,
                        fileChooserParams.mode == FileChooserParams.MODE_OPEN_MULTIPLE,
                        wantsImage,
                        wantsVideo,
                    ),
                )
                return true
            }
        }
    }

    private fun mimeTypesForChooser(acceptTypes: List<String>): Array<String> {
        val mapped = linkedSetOf<String>()
        for (raw in acceptTypes) {
            val type = raw.removePrefix(".")
            val mime = when (type) {
                "pdf" -> "application/pdf"
                "jpg", "jpeg" -> "image/jpeg"
                "png" -> "image/png"
                "webp" -> "image/webp"
                "gif" -> "image/gif"
                "doc" -> "application/msword"
                "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                else -> if (type.contains("/")) type else null
            }
            if (mime != null) mapped.add(mime)
        }
        return mapped.toTypedArray()
    }

    private fun buildFilePickerIntent(
        acceptTypes: List<String>,
        multiple: Boolean,
        wantsImage: Boolean,
        wantsVideo: Boolean,
    ): Intent {
        val mediaOnly = acceptTypes.isNotEmpty() && acceptTypes.all { type ->
            type.startsWith("image/") || type.startsWith("video/") ||
                type == ".jpg" || type == ".jpeg" || type == ".png" || type == ".webp" || type == ".gif" ||
                type == ".mp4" || type == ".mov" || type == ".webm" || type == ".3gp"
        }
        if (mediaOnly && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val pick = Intent(MediaStore.ACTION_PICK_IMAGES).apply {
                when {
                    wantsImage && !wantsVideo -> type = "image/*"
                    wantsVideo && !wantsImage -> type = "video/*"
                }
                if (multiple) {
                    putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, MediaStore.getPickImagesMaxLimit())
                }
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            if (pick.resolveActivity(packageManager) != null) return pick
        }

        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        applyAcceptTypes(intent, acceptTypes)
        if (multiple) intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        return intent
    }

    private fun applyAcceptTypes(intent: Intent, acceptTypes: List<String>) {
        val mimeTypes = mimeTypesForChooser(acceptTypes)
        val specific = mimeTypes.filterNot { it.endsWith("/*") }
        when {
            specific.size == 1 && mimeTypes.size == 1 -> {
                intent.type = specific[0]
                intent.removeExtra(Intent.EXTRA_MIME_TYPES)
            }
            mimeTypes.size > 1 -> {
                intent.type = "*/*"
                intent.putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes)
            }
            mimeTypes.size == 1 -> {
                intent.type = mimeTypes[0]
                intent.removeExtra(Intent.EXTRA_MIME_TYPES)
            }
            else -> {
                intent.type = "*/*"
                intent.removeExtra(Intent.EXTRA_MIME_TYPES)
            }
        }
    }

    private fun openImagePicker() {
        launchChooser(buildFilePickerIntent(listOf("image/*"), multiple = false, wantsImage = true, wantsVideo = false))
    }

    private fun launchChooser(intent: Intent) {
        val wrapper = Intent(this, FileChooserActivity::class.java)
            .putExtra(FileChooserActivity.EXTRA_TARGET, intent)
        try {
            fileChooserLauncher.launch(wrapper)
        } catch (_: ActivityNotFoundException) {
            finishFileChooser(null)
        }
    }

    private fun finishFileChooser(uris: Array<Uri>?) {
        val callback = filePathCallback
        filePathCallback = null
        if (uris != null) grantChosenUris(uris)
        callback?.onReceiveValue(uris)
    }

    private fun grantChosenUris(uris: Array<Uri>) {
        val webPackage = try {
            WebView.getCurrentWebViewPackage()?.packageName
        } catch (_: Exception) {
            null
        }
        for (uri in uris) {
            try {
                grantUriPermission(packageName, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                if (!webPackage.isNullOrBlank()) {
                    grantUriPermission(webPackage, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
            } catch (_: Exception) {
            }
        }
    }

    private fun openCamera(): Boolean {
        try {
            val dir = File(cacheDir, "camera").apply { mkdirs() }
            val file = File(dir, "capture-${System.currentTimeMillis()}.jpg")
            file.createNewFile()
            val uri = FileProvider.getUriForFile(this, "${packageName}.fileprovider", file)
            val cameraIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                clipData = ClipData.newRawUri("capture", uri)
            }
            val handlers = packageManager.queryIntentActivities(cameraIntent, 0)
            for (handler in handlers) {
                grantUriPermission(
                    handler.activityInfo.packageName,
                    uri,
                    Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION,
                )
            }
            cameraOutputUri = uri
            cameraLauncher.launch(cameraIntent)
            return true
        } catch (_: ActivityNotFoundException) {
            cameraOutputUri = null
            return false
        } catch (_: SecurityException) {
            cameraOutputUri = null
            return false
        } catch (_: IllegalArgumentException) {
            cameraOutputUri = null
            return false
        }
    }

    private fun injectScrollTracker() {
        if (!webView.url.orEmpty().startsWith(AppConfig.BASE_URL)) {
            return
        }
        webView.evaluateJavascript(WebAppBridge.SCROLL_TRACKER_JS, null)
    }

    private fun updateBackNavigationState() {
        backPressedCallback.isEnabled = webView.canGoBack()
    }

    private fun startAppDownload(
        url: String,
        userAgent: String?,
        contentDisposition: String?,
        mimeType: String?,
    ) {
        if (url.startsWith("blob:")) {
            webView.evaluateJavascript(AppDownloads.blobScript(url), null)
            return
        }
        if (url.startsWith("data:")) {
            saveDataDownload(url)
            return
        }
        val id = AppDownloads.enqueue(this, url, userAgent, contentDisposition, mimeType)
        if (id == null) {
            Toast.makeText(this, R.string.download_failed, Toast.LENGTH_SHORT).show()
            return
        }
        Toast.makeText(this, R.string.download_started, Toast.LENGTH_SHORT).show()
        if (url.contains("/api/company/deal-backup")) {
            watchBackupDownload(id)
        }
    }

    private fun saveDataDownload(dataUrl: String) {
        val saved = AppDownloads.saveDataUrl(this, dataUrl, null)
        Toast.makeText(
            this,
            if (saved) R.string.download_started else R.string.download_failed,
            Toast.LENGTH_SHORT,
        ).show()
    }

    private fun watchBackupDownload(id: Long) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context, intent: Intent) {
                val finished = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
                if (finished != id) return
                try {
                    ctx.unregisterReceiver(this)
                } catch (_: Exception) {
                }
                val manager = ctx.getSystemService(DownloadManager::class.java) ?: return
                val cursor = manager.query(DownloadManager.Query().setFilterById(id)) ?: return
                cursor.use {
                    if (!it.moveToFirst()) return
                    val status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                    if (status != DownloadManager.STATUS_SUCCESSFUL) return
                }
                runOnUiThread {
                    if (isDestroyed) return@runOnUiThread
                    webView.evaluateJavascript(
                        "document.cookie='deal-backup-ready=1; Path=/; Max-Age=120; SameSite=Lax'",
                        null,
                    )
                }
            }
        }
        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            applicationContext.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            applicationContext.registerReceiver(receiver, filter)
        }
    }

    private fun openExternalUrl(url: String) {
        val parsed = Uri.parse(url)
        val target = if (parsed.scheme == "tg" && parsed.host == "user") {
            val id = parsed.getQueryParameter("id")?.takeIf { it.all(Char::isDigit) && it.isNotEmpty() }
            if (id != null) Uri.parse("tg://openmessage?user_id=$id") else parsed
        } else {
            parsed
        }
        try {
            startActivity(Intent(Intent.ACTION_VIEW, target))
        } catch (_: ActivityNotFoundException) {
            // No app is installed for this link.
        }
    }

    private fun openInitialUrl(intent: Intent?) {
        val deepLink = intent?.getStringExtra(EXTRA_TARGET_URL)
        val path = deepLink?.takeIf { it.isNotBlank() } ?: "/"
        val target = if (path.startsWith("http")) path else "${AppConfig.BASE_URL}$path"

        if (!isOnline()) {
            showError(getString(R.string.error_offline))
            webView.loadUrl(target)
            return
        }

        errorView.isVisible = false
        webView.isVisible = true
        webView.loadUrl(target)
    }

    private fun reloadSite() {
        if (!isOnline()) {
            showError(getString(R.string.error_offline))
            return
        }
        errorView.isVisible = false
        webView.isVisible = true
        webView.reload()
    }

    private fun showError(message: String) {
        swipeRefresh.isRefreshing = false
        errorText.text = message
        errorView.isVisible = true
    }

    private fun isOnline(): Boolean {
        val manager = getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = manager.activeNetwork ?: return false
        val capabilities = manager.getNetworkCapabilities(network) ?: return false
        return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED
        ) {
            return
        }

        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    private fun registerFcmToken() {
        FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
            PushRegistrar.saveToken(this, token)
        }
    }

    companion object {
        const val EXTRA_TARGET_URL = "target_url"
    }
}
