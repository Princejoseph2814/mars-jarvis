package app.ejnexus.ej_nexus

import android.accessibilityservice.AccessibilityService
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.BroadcastReceiver
import android.content.IntentFilter
import android.content.Intent
import android.app.KeyguardManager
import android.os.Build
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.provider.Settings
import android.Manifest
import android.net.wifi.WifiManager
import android.content.pm.PackageManager
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : io.flutter.embedding.android.FlutterActivity() {
  private val channelName = "ej_nexus/pilot"
  override fun configureFlutterEngine(flutterEngine: io.flutter.embedding.engine.FlutterEngine) {
    super.configureFlutterEngine(flutterEngine)
    io.flutter.plugin.common.MethodChannel(flutterEngine.dartExecutor.binaryMessenger, channelName)
      .setMethodCallHandler { call, result ->
        when (call.method) {
          "openAccessibilitySettings" -> {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            result.success(true)
          }
          "isEnabled" -> result.success(PilotService.isEnabled(this))
          "isActive" -> result.success(PilotService.isActive())
          "start" -> result.success(PilotService.startSession())
          "stop" -> { PilotService.stopSession(); result.success(true) }
          "inspect" -> result.success(PilotService.inspectVisible())
          "click" -> result.success(PilotService.clickVisible(call.argument<Int>("index") ?: -1))
          "scroll" -> result.success(PilotService.scrollForward())
          else -> result.notImplemented()
        }
      }
    io.flutter.plugin.common.MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "ej_nexus/wifi")
      .setMethodCallHandler { call, result ->
        when (call.method) {
          "scanNetworks" -> {
            if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
              result.error("permission_required", "Android location permission is required by the OS to read nearby Wi-Fi scan results. EJ Nexus uses it only for this scan.", null)
            } else {
              val manager = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
              val scanFinished = CountDownLatch(1)
              val freshResults = AtomicBoolean(false)
              val receiver = object : BroadcastReceiver() {
                override fun onReceive(context: Context?, intent: Intent?) {
                  freshResults.set(intent?.getBooleanExtra(WifiManager.EXTRA_RESULTS_UPDATED, false) == true)
                  scanFinished.countDown()
                }
              }
              var receiverRegistered = false
              try {
                val filter = IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION)
                if (Build.VERSION.SDK_INT >= 33) {
                  registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
                } else {
                  @Suppress("DEPRECATION")
                  registerReceiver(receiver, filter)
                }
                receiverRegistered = true
                // Android may throttle foreground scans. If that happens, return the
                // last cached results with an explicit freshness flag instead of
                // pretending they came from a new scan.
                val scanRequested = manager.startScan()
                Thread({
                  if (scanRequested) {
                    try { scanFinished.await(9, TimeUnit.SECONDS) } catch (_: InterruptedException) { Thread.currentThread().interrupt() }
                  }
                  val rows = try {
                    manager.scanResults.map { item ->
                      val caps = item.capabilities ?: ""
                      val security = when {
                        caps.contains("EAP", true) -> "Enterprise (802.1X)"
                        caps.contains("SAE", true) || caps.contains("WPA3", true) -> "WPA3"
                        caps.contains("WPA2", true) -> "WPA2"
                        caps.contains("WPA", true) -> "WPA"
                        caps.contains("WEP", true) -> "WEP (outdated)"
                        caps.isBlank() || caps.contains("[ESS]") -> "Open"
                        else -> "Unknown / vendor-specific"
                      }
                      mapOf(
                        "ssid" to item.SSID.orEmpty(),
                        "bssid" to item.BSSID.orEmpty(),
                        "security" to security,
                        "capabilities" to caps,
                        "wpsAdvertised" to caps.contains("WPS", true),
                        "rssi" to item.level,
                        "signal" to WifiManager.calculateSignalLevel(item.level, 5),
                        "frequencyMhz" to item.frequency,
                        "channel" to when {
                          item.frequency in 2412..2472 -> (item.frequency - 2407) / 5
                          item.frequency == 2484 -> 14
                          item.frequency in 5000..5895 -> (item.frequency - 5000) / 5
                          item.frequency in 5955..7115 -> (item.frequency - 5950) / 5
                          else -> null
                        },
                        "band" to when {
                          item.frequency in 2400..2500 -> "2.4 GHz"
                          item.frequency in 4900..5900 -> "5 GHz"
                          item.frequency in 5925..7125 -> "6 GHz"
                          else -> "Unknown"
                        },
                        "wifiStandard" to if (Build.VERSION.SDK_INT >= 30) item.wifiStandard else null,
                        "channelWidth" to if (Build.VERSION.SDK_INT >= 23) item.channelWidth else null,
                        // ScanResult.timestamp is microseconds since boot; convert before comparing with elapsedRealtimeNanos().
                        "ageSeconds" to ((android.os.SystemClock.elapsedRealtimeNanos() - item.timestamp * 1_000L).coerceAtLeast(0L) / 1_000_000_000L)
                      )
                    }.distinctBy { it["bssid"] }.sortedByDescending { it["rssi"] as Int }
                  } catch (error: SecurityException) {
                    runOnUiThread {
                      if (receiverRegistered) try { unregisterReceiver(receiver) } catch (_: Exception) {}
                      result.error("wifi_access_denied", "Android blocked Wi-Fi scan access. Check app location permission and make sure Location is enabled.", null)
                    }
                    return@Thread
                  } catch (error: Exception) {
                    runOnUiThread {
                      if (receiverRegistered) try { unregisterReceiver(receiver) } catch (_: Exception) {}
                      result.error("wifi_scan_failed", error.message ?: "Wi-Fi scan failed.", null)
                    }
                    return@Thread
                  }
                  runOnUiThread {
                    if (receiverRegistered) try { unregisterReceiver(receiver) } catch (_: Exception) {}
                    result.success(mapOf(
                      "networks" to rows,
                      "scanFresh" to freshResults.get(),
                      "scanRequested" to scanRequested
                    ))
                  }
                }, "ej-wifi-scan").start()
              } catch (error: SecurityException) {
                if (receiverRegistered) try { unregisterReceiver(receiver) } catch (_: Exception) {}
                result.error("wifi_access_denied", "Android blocked Wi-Fi scanning. Check location permission and Wi-Fi scan permissions.", null)
              } catch (error: Exception) {
                if (receiverRegistered) try { unregisterReceiver(receiver) } catch (_: Exception) {}
                result.error("wifi_scan_failed", error.message ?: "Wi-Fi scan failed.", null)
              }
            }
          }
          else -> result.notImplemented()
        }
      }
  }
}

// SECURITY POLICY: Pilot has no purchase, checkout, order-submission, or payment
// authorization operation. Do not add one, even behind a confirmation prompt.
class PilotService : AccessibilityService() {
  companion object {
    @Volatile private var instance: PilotService? = null
    @Volatile private var active = false
    private const val CHANNEL = "ej_pilot_control"
    private const val NOTIFICATION_ID = 7319
    private val blocked = listOf("bank", "finance", "fintech", "wallet", "payment", "paytm", "paypal", "pay", "cash", "crypto", "trading", "invest", "password", "authenticator", "vault", "1password", "bitwarden")

    fun isEnabled(context: Context): Boolean {
      val expected = context.packageName + "/" + PilotService::class.java.name
      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
      return enabled.split(':').any { it.equals(expected, true) }
    }
    fun isActive(): Boolean = active
    fun startSession(): Boolean {
      val service = instance ?: return false
      val keyguard = service.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
      if (keyguard.isKeyguardLocked) return false
      active = true
      service.showStopNotification()
      return true
    }
    fun stopSession() {
      active = false
      instance?.let { service ->
        (service.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID)
      }
    }
    fun inspectVisible(): List<Map<String, Any?>> {
      val service = instance ?: return emptyList()
      if (!active || service.isBlockedForeground()) return emptyList()
      val root = service.rootInActiveWindow ?: return emptyList()
      val output = mutableListOf<Map<String, Any?>>()
      fun walk(node: AccessibilityNodeInfo?, depth: Int) {
        if (node == null || depth > 12 || output.size >= 80) return
        val sensitive = service.isSensitive(node)
        val prohibited = service.isProhibitedAction(node)
        val label = if (sensitive) "[REDACTED]" else (node.contentDescription ?: node.text)?.toString()?.take(160)
        if (!label.isNullOrBlank() || node.isClickable || node.isScrollable) {
          output.add(mapOf("label" to (label ?: ""), "clickable" to (node.isClickable && !prohibited && !sensitive), "scrollable" to node.isScrollable, "actionBlocked" to prohibited, "class" to node.className?.toString()?.substringAfterLast('.')?.take(48)))
        }
        for (i in 0 until node.childCount) {
          val child = node.getChild(i) ?: continue
          walk(child, depth + 1)
          child.recycle()
        }
      }
      walk(root, 0)
      root.recycle()
      return output
    }
    fun clickVisible(index: Int): Boolean {
      val service = instance ?: return false
      if (index !in 0..79 || !active || service.isBlockedForeground()) return false
      val root = service.rootInActiveWindow ?: return false
      var position = 0
      var found = false
      var clicked = false
      fun walk(node: AccessibilityNodeInfo?, depth: Int) {
        if (node == null || depth > 12 || found) return
        val sensitive = service.isSensitive(node)
        val label = if (sensitive) "[REDACTED]" else (node.contentDescription ?: node.text)?.toString()?.take(160)
        val included = !label.isNullOrBlank() || node.isClickable || node.isScrollable
        if (included) {
          if (position == index) {
            found = true
            // Never activate credential fields or editable text inputs.
            if (!sensitive && !service.isProhibitedAction(node) && node.isClickable && !node.isEditable) {
              clicked = node.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            }
            return
          }
          position++
        }
        for (i in 0 until node.childCount) {
          if (found) break
          val child = node.getChild(i) ?: continue
          walk(child, depth + 1)
          child.recycle()
        }
      }
      try {
        walk(root, 0)
      } finally {
        root.recycle()
      }
      return clicked
    }
    fun scrollForward(): Boolean {
      val service = instance ?: return false
      if (!active || service.isBlockedForeground()) return false
      val root = service.rootInActiveWindow ?: return false
      try {
        // WebView and native screens often expose the scrollable child rather
        // than the window root. Try visible scrollable nodes first.
        val candidates = mutableListOf<AccessibilityNodeInfo>()
        fun collect(node: AccessibilityNodeInfo, depth: Int) {
          if (depth > 14 || candidates.size >= 40) return
          for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            val keepForAction = child.isScrollable && candidates.size < 40
            if (keepForAction) candidates.add(child)
            collect(child, depth + 1)
            if (!keepForAction) child.recycle()
          }
        }
        collect(root, 0)
        var moved = false
        try {
          for (node in candidates) {
            if (!moved) moved = node.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
          }
        } finally {
          candidates.forEach { try { it.recycle() } catch (_: Exception) {} }
        }
        if (!moved) {
          // Some accessibility trees omit isScrollable; make one root-level
          // attempt as a safe fallback.
          moved = root.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)
        }
        root.recycle()
        return moved
      } catch (_: Exception) {
        try { root.recycle() } catch (_: Exception) {}
        return false
      }
    }
  }

  override fun onServiceConnected() { super.onServiceConnected(); instance = this }
  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (!active) return
    val keyguard = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    if (keyguard.isKeyguardLocked || isBlockedForeground()) stopSession()
  }
  override fun onInterrupt() { stopSession() }
  override fun onUnbind(intent: Intent?): Boolean { stopSession(); instance = null; return super.onUnbind(intent) }

  private fun isBlockedForeground(): Boolean {
    val root = rootInActiveWindow ?: return false
    return try {
      val pkg = root.packageName?.toString()?.lowercase() ?: return false
      blocked.any { pkg.contains(it) }
    } finally {
      root.recycle()
    }
  }
  private fun isSensitive(node: AccessibilityNodeInfo): Boolean {
    val input = node.inputType
    val passwordFlag = input and 0x00000080 != 0 || input and 0x00000010 != 0 || input and 0x000000E0 != 0
    val hint = (if (Build.VERSION.SDK_INT >= 26) node.hintText?.toString() ?: "" else "") + " " + (node.contentDescription?.toString() ?: "") + " " + (node.text?.toString() ?: "")
    val sensitiveWords = listOf("password", "passcode", "pin", "otp", "one-time", "verification code", "card number", "cvv", "security code")
    val looksLikeCredential = Regex("""(?<!\d)(?:\d[ -]?){4,19}(?!\d)""").containsMatchIn(hint)
    return node.isPassword || passwordFlag || looksLikeCredential || sensitiveWords.any { hint.contains(it, true) }
  }

  // Pilot must never initiate purchases, bookings, subscriptions, donations,
  // transfers, checkout, or payment flows in any app or browser.
  private fun isProhibitedAction(node: AccessibilityNodeInfo): Boolean {
    val blockedPhrases = listOf(
      "buy now", "purchase", "checkout", "add to cart", "add to bag",
      "place order", "submit order", "complete order", "order now",
      "pay now", "make payment", "confirm payment", "continue to payment",
      "proceed to checkout", "transfer money", "send money", "subscribe",
      "donate", "book now", "reserve now", "confirm booking", "rent now"
    )
    var current: AccessibilityNodeInfo? = node
    var ownsCurrent = false
    var depth = 0
    try {
      while (current != null && depth < 4) {
        val candidate = current
        val text = buildString {
          append(candidate.text?.toString().orEmpty())
          append(' ')
          append(candidate.contentDescription?.toString().orEmpty())
          if (Build.VERSION.SDK_INT >= 26) {
            append(' ')
            append(candidate.hintText?.toString().orEmpty())
          }
        }.lowercase().replace(Regex("""\\s+"""), " ").trim()
        if (blockedPhrases.any { phrase -> text.contains(phrase) }) return true
        val parent = candidate.parent
        if (ownsCurrent) candidate.recycle()
        current = parent
        ownsCurrent = parent != null
        depth++
      }
      return false
    } finally {
      if (ownsCurrent) try { current?.recycle() } catch (_: Exception) {}
    }
  }
  private fun showStopNotification() {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(CHANNEL, "EJ Nexus Pilot", NotificationManager.IMPORTANCE_LOW))
    val stop = Intent(this, PilotStopReceiver::class.java)
    val pending = PendingIntent.getBroadcast(this, 7319, stop, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val notification = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
    notification.setSmallIcon(android.R.drawable.ic_media_pause)
      .setContentTitle("EJ Nexus Pilot is active")
      .setContentText("Tap STOP to end device assistance.")
      .setOngoing(true)
      .addAction(Notification.Action.Builder(android.R.drawable.ic_media_pause, "STOP", pending).build())
    manager.notify(NOTIFICATION_ID, notification.build())
  }
}
class PilotStopReceiver : android.content.BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) { PilotService.stopSession() }
}
