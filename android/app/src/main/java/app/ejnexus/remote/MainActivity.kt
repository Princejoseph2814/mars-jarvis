package app.ejnexus.remote

import android.app.Activity
import android.os.Bundle
import android.net.wifi.WifiManager
import android.view.Gravity
import android.view.ViewGroup
import android.widget.*
import android.graphics.Color
import kotlinx.coroutines.*
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.FormBody
import java.net.DatagramPacket
import java.net.MulticastSocket
import java.net.InetAddress
import java.util.concurrent.TimeUnit

class MainActivity : Activity() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val http = OkHttpClient.Builder().connectTimeout(3, TimeUnit.SECONDS).readTimeout(3, TimeUnit.SECONDS).build()
    private lateinit var status: TextView
    private lateinit var ip: EditText
    private lateinit var brand: Spinner
    private var multicastLock: WifiManager.MulticastLock? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(5, 12, 25)
        window.navigationBarColor = Color.rgb(5, 12, 25)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 28, 24, 24)
            setBackgroundColor(Color.rgb(5, 12, 25))
        }
        fun text(value: String, size: Float = 16f) = TextView(this).apply {
            text = value; textSize = size; setTextColor(Color.rgb(220, 238, 255))
            setPadding(0, 8, 0, 8)
        }
        root.addView(text("EJ NEXUS  /  UNIVERSAL REMOTE", 20f))
        root.addView(text("Connect your TV over the same Wi-Fi network. Support depends on the TV operating system and model."))
        val wifi = applicationContext.getSystemService(WIFI_SERVICE) as WifiManager
        multicastLock = wifi.createMulticastLock("ejnexus-remote-discovery").apply { setReferenceCounted(false) }
        brand = Spinner(this)
        brand.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item,
            listOf("Roku TV (ECP available)", "Samsung Tizen (adapter pending)", "LG webOS (adapter pending)", "Android / Google TV (adapter pending)", "Amazon Fire TV (adapter pending)", "Hisense VIDAA (adapter pending)", "Other TV (manual protocol needed)"))
        root.addView(brand)
        ip = EditText(this).apply {
            hint = "TV IP address (e.g. 192.168.1.25)"
            setSingleLine(true); setTextColor(Color.WHITE); setHintTextColor(Color.GRAY)
        }
        root.addView(ip)
        val discover = Button(this).apply { text = "Discover Roku TVs"; setOnClickListener { discoverRoku() } }
        root.addView(discover)
        val connect = Button(this).apply { text = "Connect"; setOnClickListener { connectTv() } }
        root.addView(connect)
        root.addView(text("REMOTE CONTROLS", 17f))
        val pad = GridLayout(this).apply { columnCount = 3; rowCount = 3 }
        val controls = listOf("","▲","","◀","OK","▶","","▼","")
        controls.forEach { label ->
            val b = Button(this).apply { text = label; isEnabled = label.isNotEmpty(); setOnClickListener { rokuKey(when(label) { "▲"->"Up"; "▼"->"Down"; "◀"->"Left"; "▶"->"Right"; else->"Select" }) } }
            pad.addView(b, GridLayout.LayoutParams().apply { width = 0; height = ViewGroup.LayoutParams.WRAP_CONTENT; columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f) })
        }
        root.addView(pad)
        val row = LinearLayout(this).apply { gravity = Gravity.CENTER; orientation = LinearLayout.HORIZONTAL }
        listOf("Back" to "Back", "Home" to "Home", "Play / Pause" to "Play").forEach { (label,key) ->
            row.addView(Button(this).apply { text = label; setOnClickListener { rokuKey(key) } })
        }
        root.addView(row)
        status = text("Status: not connected")
        root.addView(status)
        root.addView(text("Initial build: Roku ECP controls are implemented. Other TV systems are listed while their secure pairing adapters are developed."))
        setContentView(root)
    }

    private fun setStatus(s: String) { status.text = "Status: $s" }
    private fun host(): String = ip.text.toString().trim().removePrefix("http://").removeSuffix("/")
    private fun connectTv() {
        if (brand.selectedItemPosition != 0) {
            setStatus("this TV adapter is not available yet; Roku ECP is the only implemented adapter")
            return
        }
        val address = host()
        if (address.isBlank()) { setStatus("enter the TV's local IP address"); return }
        scope.launch(Dispatchers.IO) {
            val result = runCatching {
                http.newCall(Request.Builder().url("http://$address:8060/query/device-info").build()).execute().use { it.code }
            }
            withContext(Dispatchers.Main) { setStatus(if (result.getOrNull() == 200) "connected to Roku at $address" else "connection failed; check TV brand, IP and Wi-Fi") }
        }
    }
    private fun rokuKey(key: String) {
        if (brand.selectedItemPosition != 0) {
            setStatus("remote controls for this TV system are not available yet")
            return
        }
        val address = host()
        if (address.isBlank()) { setStatus("enter or discover a Roku TV first"); return }
        scope.launch(Dispatchers.IO) {
            val result = runCatching {
                http.newCall(Request.Builder().url("http://$address:8060/keypress/$key").post(FormBody.Builder().build()).build()).execute().use { it.code }
            }
            withContext(Dispatchers.Main) { setStatus(if (result.getOrNull()?.let { it in 200..299 } == true) "sent $key" else "command failed; this control needs a compatible Roku TV") }
        }
    }
    private fun discoverRoku() {
        if (brand.selectedItemPosition != 0) {
            setStatus("automatic discovery currently supports Roku only")
            return
        }
        setStatus("searching local network for Roku devices…")
        scope.launch(Dispatchers.IO) {
            val found = runCatching {
                val socket = MulticastSocket()
                socket.soTimeout = 1800
                val group = InetAddress.getByName("239.255.255.250")
                val request = ("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: roku:ecp\r\n\r\n").toByteArray()
                socket.send(DatagramPacket(request, request.size, group, 1900))
                val buffer = ByteArray(4096)
                val packet = DatagramPacket(buffer, buffer.size)
                socket.receive(packet)
                socket.close()
                packet.address.hostAddress
            }
            withContext(Dispatchers.Main) {
                if (found.isSuccess) { ip.setText(found.getOrNull()); setStatus("Roku found at ${found.getOrNull()} — tap Connect") }
                else setStatus("no Roku response found; enter the TV IP manually")
            }
        }
    }
    override fun onDestroy() { if (multicastLock?.isHeld == true) multicastLock?.release(); scope.cancel(); super.onDestroy() }
}
