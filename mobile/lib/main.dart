import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:webview_flutter/webview_flutter.dart';

const _supabaseUrl = 'https://fuyhihdqzjydqdpzntkp.supabase.co';
const _publishableKey = 'sb_publishable_tMujSlPno6v5MRvHScWBMw_YyvI_HjX';
const _accent = Color(0xFF5AB4FF);
const _bg = Color(0xFF020817);
const _panel = Color(0xFF0E224E);

Future<void> main() async { WidgetsFlutterBinding.ensureInitialized(); await Supabase.initialize(url: _supabaseUrl, anonKey: _publishableKey); runApp(const EjNexusApp()); }

class EjNexusApp extends StatelessWidget {
  const EjNexusApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'EJ Nexus',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: _bg,
        colorScheme: const ColorScheme.dark(
          primary: _accent,
          secondary: Color(0xFF8C7BFF),
          surface: _panel,
        ),
        useMaterial3: true,
        fontFamily: 'Roboto',
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: _panel,
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(18),
            borderSide: BorderSide(color: _accent.withOpacity(.18)),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(18),
            borderSide: BorderSide(color: _accent.withOpacity(.18)),
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(18),
            borderSide: const BorderSide(color: _accent),
          ),
        ),
      ),
      home: const NexusShell(),
    );
  }
}

class NexusShell extends StatefulWidget {
  const NexusShell({super.key});
  @override
  State<NexusShell> createState() => _NexusShellState();
}

class _NexusShellState extends State<NexusShell> {
  String _section = 'home';
  bool _menuOpen = false;
  String _preferredName = 'Commander';

  static const _items = <(String, String, IconData)>[
    ('home', 'Home', Icons.home_outlined),
    ('notes', 'Notes', Icons.edit_note),
    ('tasks', 'Tasks', Icons.task_alt),
    ('study', 'Study mode', Icons.menu_book_outlined),
    ('research', 'Research', Icons.search),
    ('commands', 'Command Centre', Icons.hub_outlined),
    ('settings', 'Settings', Icons.settings_outlined),
  ];

  @override
  void initState() { super.initState(); _loadName(); }

  Future<void> _loadName() async {
    final prefs = await SharedPreferences.getInstance();
    if (mounted) setState(() => _preferredName = prefs.getString('preferred_name') ?? 'Commander');
  }

  void _open(String section) => setState(() { _section = section; _menuOpen = false; });

  Widget _page() {
    switch (_section) {
      case 'chat': return const NexusChat();
      case 'agent':
      case 'commands': return const AgentCorePage();
      case 'study': return const StudyPage();
      case 'settings': return SettingsPage(name: _preferredName, onNameChanged: (v) => setState(() => _preferredName = v));
      case 'notes': return const LocalCollectionPage(kind: 'notes');
      case 'tasks': return const LocalCollectionPage(kind: 'tasks');
      case 'research': return const OriginalSectionPage(title: 'Research', subtitle: 'Explore topics and organise findings', icon: Icons.search);
      default: return NexusHome(name: _preferredName, onOpen: (i) {
        switch (i) {
          case 1: _open('chat'); break;
          case 2: _open('agent'); break;
          case 3: _open('study'); break;
          case 4: _open('notes'); break;
          case 5: _open('tasks'); break;
          case 6: _open('research'); break;
          default: _open('agent');
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Stack(children: [
      Positioned.fill(child: SafeArea(child: _page())),
      if (_menuOpen) Positioned.fill(child: GestureDetector(
        onTap: () => setState(() => _menuOpen = false),
        child: Container(color: Colors.black.withOpacity(.62)),
      )),
      if (_menuOpen) Positioned(
        right: 14, bottom: 82, width: 236,
        child: Material(
          color: const Color(0xFF07152B),
          elevation: 22,
          borderRadius: BorderRadius.circular(16),
          child: Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: const Color(0xFF07152B),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: _accent.withOpacity(.5)),
              boxShadow: [BoxShadow(color: _accent.withOpacity(.12), blurRadius: 22)],
            ),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              const Padding(
                padding: EdgeInsets.fromLTRB(9, 8, 9, 12),
                child: Align(alignment: Alignment.centerLeft, child: Text('EJ NEXUS', style: TextStyle(color: _accent, letterSpacing: 3, fontWeight: FontWeight.w800))),
              ),
              for (final item in _items) InkWell(
                borderRadius: BorderRadius.circular(9),
                onTap: () => _open(item.$1),
                child: Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
                  decoration: BoxDecoration(color: _section == item.$1 ? _accent.withOpacity(.14) : Colors.transparent, borderRadius: BorderRadius.circular(9)),
                  child: Row(children: [
                    Icon(item.$3, color: _section == item.$1 ? _accent : Colors.white70, size: 19),
                    const SizedBox(width: 12),
                    Text(item.$2, style: TextStyle(color: _section == item.$1 ? _accent : Colors.white, fontWeight: _section == item.$1 ? FontWeight.w700 : FontWeight.w500)),
                  ]),
                ),
              ),
              const Divider(color: Color(0x444F9BD8)),
              InkWell(onTap: () => _open('chat'), child: const Padding(
                padding: EdgeInsets.all(10),
                child: Row(children: [Icon(Icons.forum_outlined, color: _accent), SizedBox(width: 12), Text('Talk to Jarvis', style: TextStyle(color: _accent, fontWeight: FontWeight.w700))]),
              )),
            ]),
          ),
        ),
      ),
      Positioned(right: 18, bottom: 18, child: SafeArea(
        top: false, left: false,
        child: FloatingActionButton(
          heroTag: 'nexusMenu', mini: true,
          backgroundColor: const Color(0xFF07152B), foregroundColor: _accent,
          elevation: 12,
          onPressed: () => setState(() => _menuOpen = !_menuOpen),
          child: Icon(_menuOpen ? Icons.close : Icons.menu),
        ),
      )),
    ]),
  );
}

class OriginalSectionPage extends StatelessWidget {
  final String title, subtitle;
  final IconData icon;
  const OriginalSectionPage({super.key, required this.title, required this.subtitle, required this.icon});
  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.fromLTRB(18, 24, 18, 100), children: [
    Text('EJ NEXUS  /  ${title.toUpperCase()}', style: const TextStyle(color: _accent, fontSize: 10, letterSpacing: 2, fontWeight: FontWeight.bold)),
    const SizedBox(height: 16),
    Container(
      padding: const EdgeInsets.all(17),
      decoration: BoxDecoration(color: const Color(0xCC0A1A35), borderRadius: BorderRadius.circular(16), border: Border.all(color: _accent.withOpacity(.25))),
      child: Row(children: [Icon(icon, color: _accent, size: 27), const SizedBox(width: 12), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800)),
        const SizedBox(height: 4), Text(subtitle, style: const TextStyle(color: Colors.white60, fontSize: 12)),
      ]))]),
    ),
    const SizedBox(height: 12),
    Container(padding: const EdgeInsets.all(15), decoration: BoxDecoration(color: const Color(0xCC0A1A35), borderRadius: BorderRadius.circular(14), border: Border.all(color: _accent.withOpacity(.16))),
      child: const Text('This section is being connected to its original EJ Nexus feature and data services. The live website remains unchanged during the native rebuild.', style: TextStyle(color: Colors.white70, height: 1.5))),
  ]);
}


class LocalCollectionPage extends StatefulWidget {
  final String kind;
  const LocalCollectionPage({super.key, required this.kind});
  @override
  State<LocalCollectionPage> createState() => _LocalCollectionPageState();
}

class _LocalCollectionPageState extends State<LocalCollectionPage> {
  List<Map<String, dynamic>> _items = [];
  bool _loading = true;
  bool get _isTasks => widget.kind == 'tasks';
  String get _storageKey => 'ej_nexus_' + widget.kind + '_v1';

  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_storageKey);
    if (raw != null) {
      try {
        final decoded = jsonDecode(raw) as List;
        _items = decoded.map((item) => Map<String, dynamic>.from(item as Map)).toList();
      } catch (_) { _items = []; }
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _persist() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_storageKey, jsonEncode(_items));
  }

  Future<void> _addItem() async {
    final controller = TextEditingController();
    final value = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: const Color(0xFF07152B),
        title: Text(_isTasks ? 'Add a task' : 'New note'),
        content: TextField(
          controller: controller,
          autofocus: true,
          minLines: 1,
          maxLines: 5,
          textInputAction: TextInputAction.newline,
          decoration: InputDecoration(hintText: _isTasks ? 'What needs to be done?' : 'Write your note…', filled: true, fillColor: _panel),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(dialogContext, controller.text.trim()), child: const Text('Save')),
        ],
      ),
    );
    controller.dispose();
    if (value == null || value.trim().isEmpty) return;
    setState(() => _items.insert(0, {'id': DateTime.now().microsecondsSinceEpoch.toString(), 'text': value.trim(), 'done': false}));
    await _persist();
  }

  Future<void> _toggleItem(int index, bool checked) async {
    setState(() => _items[index]['done'] = checked);
    await _persist();
  }

  Future<void> _deleteItem(int index) async {
    setState(() => _items.removeAt(index));
    await _persist();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: Colors.transparent,
    body: SafeArea(
      child: Column(children: [
        _PageHeader(title: _isTasks ? 'Tasks' : 'Notes', subtitle: _isTasks ? 'Your saved tasks on this device' : 'Your private notes on this device'),
        Expanded(
          child: _loading
            ? const Center(child: CircularProgressIndicator(color: _accent))
            : _items.isEmpty
              ? Center(child: Padding(
                  padding: const EdgeInsets.all(28),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Icon(_isTasks ? Icons.task_alt : Icons.edit_note, color: _accent, size: 42),
                    const SizedBox(height: 12),
                    Text(_isTasks ? 'No tasks yet' : 'No notes yet', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 17)),
                    const SizedBox(height: 6),
                    Text(_isTasks ? 'Add a task to start organising your day.' : 'Save an idea or something you want to remember.', textAlign: TextAlign.center, style: const TextStyle(color: Colors.white60)),
                  ]),
                ))
              : ListView.builder(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 90),
                  itemCount: _items.length,
                  itemBuilder: (context, index) {
                    final item = _items[index];
                    final done = item['done'] == true;
                    return Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      decoration: BoxDecoration(color: _panel, borderRadius: BorderRadius.circular(15), border: Border.all(color: _accent.withOpacity(.17))),
                      child: Row(children: [
                        if (_isTasks) Checkbox(value: done, activeColor: _accent, onChanged: (v) => _toggleItem(index, v ?? false)),
                        Expanded(child: Padding(
                          padding: EdgeInsets.symmetric(horizontal: _isTasks ? 2 : 15, vertical: 14),
                          child: Text(item['text']?.toString() ?? '', style: TextStyle(color: done ? Colors.white38 : Colors.white, decoration: done ? TextDecoration.lineThrough : null, height: 1.4)),
                        )),
                        IconButton(tooltip: 'Delete', onPressed: () => _deleteItem(index), icon: const Icon(Icons.delete_outline, color: Colors.white54)),
                      ]),
                    );
                  },
                ),
        ),
      ]),
    ),
    floatingActionButton: FloatingActionButton(onPressed: _addItem, backgroundColor: _accent, foregroundColor: _bg, child: const Icon(Icons.add)),
  );
}


class NexusHome extends StatelessWidget {
  final String name;
  final ValueChanged<int> onOpen;
  const NexusHome({super.key, required this.name, required this.onOpen});

  Widget _panel({required Widget child, EdgeInsets padding = const EdgeInsets.all(15)}) =>
    Container(
      padding: padding,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xB8204696), Color(0xC8081638)],
        ),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: _accent.withOpacity(.28)),
        boxShadow: [BoxShadow(color: _accent.withOpacity(.07), blurRadius: 20, spreadRadius: 1)],
      ),
      child: child,
    );

  Widget _sectionLabel(String text) => Padding(
    padding: const EdgeInsets.only(bottom: 9),
    child: Text(text.toUpperCase(), style: const TextStyle(color: _accent, letterSpacing: 2.2, fontSize: 10, fontWeight: FontWeight.w800)),
  );

  Widget _chip(String label, IconData icon, VoidCallback action) => InkWell(
    onTap: action,
    borderRadius: BorderRadius.circular(30),
    child: Container(
      margin: const EdgeInsets.only(right: 7, bottom: 7),
      padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 8),
      decoration: BoxDecoration(
        color: _accent.withOpacity(.09),
        borderRadius: BorderRadius.circular(30),
        border: Border.all(color: _accent.withOpacity(.25)),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 14, color: _accent),
        const SizedBox(width: 6),
        Text(label, style: const TextStyle(fontSize: 11, color: Colors.white)),
      ]),
    ),
  );

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(14, 16, 14, 100),
      children: [
        Row(children: [
          const Icon(Icons.blur_on, color: _accent, size: 28),
          const SizedBox(width: 9),
          const Text('EJ NEXUS', style: TextStyle(letterSpacing: 3, fontWeight: FontWeight.w800, fontSize: 17)),
          const Spacer(),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
            decoration: BoxDecoration(color: _accent.withOpacity(.08), borderRadius: BorderRadius.circular(20), border: Border.all(color: _accent.withOpacity(.28))),
            child: const Text('JARVIS ONLINE', style: TextStyle(color: _accent, fontSize: 8, letterSpacing: 1.1)),
          ),
        ]),
        const SizedBox(height: 12),
        _panel(child: Row(children: [
          const _HudReactor(size: 54),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('JARVIS', style: TextStyle(color: _accent, letterSpacing: 1.8, fontWeight: FontWeight.w800, fontSize: 13)),
            const SizedBox(height: 2),
            const Text('Your personal AI assistant · EJ Nexus', style: TextStyle(color: Colors.white70, fontSize: 11)),
            const SizedBox(height: 5),
            Text('Welcome back, $name.', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
          ])),
        ])),
        const SizedBox(height: 11),
        _panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            const Expanded(child: Text('YOUR DAILY BRIEFING', style: TextStyle(color: _accent, letterSpacing: 1.4, fontSize: 10, fontWeight: FontWeight.w800))),
            TextButton(onPressed: () => onOpen(1), child: const Text('Ask Jarvis', style: TextStyle(fontSize: 11))),
          ]),
          const Text('Your day, organised.', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          const Text('Ask Jarvis to review your priorities, tasks and plans for today.', style: TextStyle(color: Colors.white60, fontSize: 11, height: 1.45)),
        ])),
        const SizedBox(height: 11),
        _panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            const Expanded(child: Text('ACTION MODE', style: TextStyle(color: _accent, letterSpacing: 1.5, fontSize: 10, fontWeight: FontWeight.w800))),
            const Text('Tell Jarvis what to do', style: TextStyle(color: Colors.white60, fontSize: 10)),
          ]),
          const SizedBox(height: 5),
          const Text('Organise your day with simple actions.', style: TextStyle(color: Colors.white70, fontSize: 11)),
          const SizedBox(height: 10),
          Wrap(children: [
            _chip('Add a task', Icons.add_task, () => onOpen(5)),
            _chip('Save a note', Icons.edit_note, () => onOpen(4)),
            _chip('View tasks', Icons.checklist, () => onOpen(5)),
            _chip('Research', Icons.search, () => onOpen(6)),
          ]),
        ])),
        const SizedBox(height: 13),
        _sectionLabel('How would you like to use Jarvis?'),
        _panel(child: Column(children: [
          const _HudReactor(size: 132),
          const SizedBox(height: 8),
          const Text('Choose chat to start a conversation', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
          const SizedBox(height: 4),
          const Text('Voice controls are being migrated to native Android.', textAlign: TextAlign.center, style: TextStyle(color: Colors.white60, fontSize: 11)),
          const SizedBox(height: 12),
          SizedBox(width: double.infinity, child: FilledButton.icon(
            onPressed: () => onOpen(1),
            icon: const Icon(Icons.forum_outlined),
            label: const Text('Use chat'),
            style: FilledButton.styleFrom(backgroundColor: _accent, foregroundColor: _bg, padding: const EdgeInsets.symmetric(vertical: 13)),
          )),
        ])),
        const SizedBox(height: 15),
        _sectionLabel('Command centre'),
        _ActionTile(icon: Icons.forum_outlined, title: 'Talk to Jarvis', subtitle: 'Chat with your AI assistant', onTap: () => onOpen(1)),
        _ActionTile(icon: Icons.hub_outlined, title: 'Agent Core', subtitle: 'Intelligence, planning and memory', onTap: () => onOpen(2)),
        _ActionTile(icon: Icons.school_outlined, title: 'Study Hub', subtitle: 'Learn, practise and revise', onTap: () => onOpen(3)),
      ],
    );
  }
}

class _HudReactor extends StatefulWidget {
  final double size;
  const _HudReactor({required this.size});
  @override
  State<_HudReactor> createState() => _HudReactorState();
}

class _HudReactorState extends State<_HudReactor> with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  @override
  void initState() {
    super.initState();
    _controller = AnimationController(vsync: this, duration: const Duration(seconds: 14))..repeat();
  }
  @override
  void dispose() { _controller.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => SizedBox(
    width: widget.size,
    height: widget.size,
    child: AnimatedBuilder(
      animation: _controller,
      builder: (_, __) => CustomPaint(
        painter: _HudReactorPainter(_controller.value),
        child: Center(child: Container(
          width: widget.size * .23,
          height: widget.size * .23,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: _accent.withOpacity(.45),
            boxShadow: [BoxShadow(color: _accent.withOpacity(.7), blurRadius: widget.size * .16, spreadRadius: 2)],
          ),
          child: Icon(Icons.auto_awesome, color: Colors.white.withOpacity(.9), size: widget.size * .13),
        )),
      ),
    ),
  );
}

class _HudReactorPainter extends CustomPainter {
  final double progress;
  _HudReactorPainter(this.progress);
  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.shortestSide / 2;
    final rings = <(double, double, double)>[(.92, .0, 1.8), (.70, 1.4, 1.2), (.48, .4, 1.0)];
    for (var i = 0; i < rings.length; i++) {
      final ring = rings[i];
      final paint = Paint()
        ..color = (i == 2 ? const Color(0xFFFFC857) : _accent).withOpacity(i == 0 ? .75 : .48)
        ..style = PaintingStyle.stroke
        ..strokeWidth = ring.$3;
      canvas.save();
      canvas.translate(center.dx, center.dy);
      canvas.rotate(progress * 6.28318 * (i.isEven ? 1 : -1) + ring.$2);
      final rect = Rect.fromCircle(center: Offset.zero, radius: radius * ring.$1);
      canvas.drawArc(rect, 0, 4.9, false, paint);
      final dotPaint = Paint()..color = paint.color..style = PaintingStyle.fill;
      canvas.drawCircle(Offset(radius * ring.$1, 0), radius * .025, dotPaint);
      canvas.restore();
    }
    final glow = Paint()..color = _accent.withOpacity(.06)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 8);
    canvas.drawCircle(center, radius * .3, glow);
  }
  @override
  bool shouldRepaint(covariant _HudReactorPainter oldDelegate) => oldDelegate.progress != progress;
}

class _StatusCard extends StatelessWidget {
  const _StatusCard();
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(color: _panel, borderRadius: BorderRadius.circular(18), border: Border.all(color: _accent.withOpacity(.2))),
    child: const Row(children: [
      Icon(Icons.circle, color: Color(0xFF62E6B2), size: 9),
      SizedBox(width: 10),
      Expanded(child: Text('NATIVE APP SHELL', style: TextStyle(letterSpacing: 1.3, fontWeight: FontWeight.w700, fontSize: 11))),
      Text('FOUNDATION BUILD', style: TextStyle(color: _accent, fontSize: 9, letterSpacing: 1)),
    ]),
  );
}

class _ActionTile extends StatelessWidget {
  final IconData icon;
  final String title, subtitle;
  final VoidCallback onTap;
  const _ActionTile({required this.icon, required this.title, required this.subtitle, required this.onTap});
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Material(
      color: _panel,
      borderRadius: BorderRadius.circular(17),
      child: InkWell(
        borderRadius: BorderRadius.circular(17),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(17), border: Border.all(color: Colors.white.withOpacity(.06))),
          child: Row(children: [
            Icon(icon, color: _accent, size: 25),
            const SizedBox(width: 14),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              Text(subtitle, style: const TextStyle(color: Colors.white54, fontSize: 12)),
            ])),
            const Icon(Icons.chevron_right, color: Colors.white38),
          ]),
        ),
      ),
    ),
  );
}

class _ChatMessage {
  final String text;
  final bool fromUser;
  const _ChatMessage(this.text, this.fromUser);
}

class NexusChat extends StatefulWidget {
  const NexusChat({super.key});
  @override
  State<NexusChat> createState() => _NexusChatState();
}

class _NexusChatState extends State<NexusChat> {
  final _input = TextEditingController();
  final _scroll = ScrollController();
  List<_ChatMessage> _messages = [
    const _ChatMessage('EJ Nexus native interface is online. How can I help?', false),
  ];
  bool _busy = false;
  List<Map<String, dynamic>> _history = [];
  String _sessionId = DateTime.now().microsecondsSinceEpoch.toString();

  @override
  void initState() { super.initState(); _loadHistory(); }

  Future<void> _loadHistory() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('ej_nexus_chat_history_v1');
    if (raw == null) return;
    try {
      final parsed = jsonDecode(raw) as List;
      if (mounted) setState(() => _history = parsed.map((x) => Map<String, dynamic>.from(x as Map)).toList());
    } catch (_) {}
  }

  Future<void> _saveCurrentSession() async {
    if (_messages.length < 2) return;
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('ej_nexus_chat_history_v1');
    List<Map<String, dynamic>> sessions = [];
    if (raw != null) {
      try { sessions = (jsonDecode(raw) as List).map((x) => Map<String, dynamic>.from(x as Map)).toList(); } catch (_) {}
    }
    final entry = {
      'id': _sessionId,
      'updated': DateTime.now().millisecondsSinceEpoch,
      'preview': _messages.last.text,
      'messages': _messages.map((m) => {'text': m.text, 'fromUser': m.fromUser}).toList(),
    };
    final existing = sessions.indexWhere((x) => x['id'] == _sessionId);
    if (existing >= 0) { sessions[existing] = entry; } else { sessions.insert(0, entry); }
    sessions.sort((a, b) => (b['updated'] as num).compareTo(a['updated'] as num));
    if (sessions.length > 40) sessions = sessions.take(40).toList();
    await prefs.setString('ej_nexus_chat_history_v1', jsonEncode(sessions));
    if (mounted) setState(() => _history = sessions);
  }

  Future<void> _newChat() async {
    if (_busy) return;
    await _saveCurrentSession();
    if (!mounted) return;
    setState(() {
      _sessionId = DateTime.now().microsecondsSinceEpoch.toString();
      _messages
        ..clear()
        ..add(const _ChatMessage('EJ Nexus is ready. How can I help?', false));
      _input.clear();
    });
  }

  Future<void> _openHistory() async {
    await _loadHistory();
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: const Color(0xFF07152B),
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (sheetContext) => SafeArea(
        child: SizedBox(
          height: MediaQuery.of(sheetContext).size.height * .72,
          child: Column(children: [
            Padding(padding: const EdgeInsets.all(17), child: Row(children: [
              const Expanded(child: Text('Conversation history', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
              IconButton(onPressed: () => Navigator.pop(sheetContext), icon: const Icon(Icons.close)),
            ])),
            Expanded(child: _history.isEmpty
              ? const Center(child: Text('Your saved conversations will appear here.', style: TextStyle(color: Colors.white60)))
              : ListView.builder(
                  itemCount: _history.length,
                  itemBuilder: (_, i) {
                    final session = _history[i];
                    final preview = session['preview']?.toString() ?? 'Conversation';
                    return ListTile(
                      leading: const Icon(Icons.forum_outlined, color: _accent),
                      title: Text(preview, maxLines: 2, overflow: TextOverflow.ellipsis),
                      subtitle: Text(DateTime.fromMillisecondsSinceEpoch((session['updated'] as num).toInt()).toLocal().toString().substring(0, 16), style: const TextStyle(color: Colors.white54, fontSize: 11)),
                      onTap: () {
                        final list = (session['messages'] as List? ?? []).map((x) => _ChatMessage((x['text'] ?? '').toString(), x['fromUser'] == true)).toList();
                        setState(() { _sessionId = session['id'].toString(); _messages = list; });
                        Navigator.pop(sheetContext);
                        _jumpToBottom();
                      },
                    );
                  },
                )),
          ]),
        ),
      ),
    );
  }

  Future<void> _send() async {
    final prompt = _input.text.trim();
    if (prompt.isEmpty || _busy) return;
    setState(() { _messages.add(_ChatMessage(prompt, true)); _busy = true; });
    _input.clear();
    _jumpToBottom();
    await _saveCurrentSession();
    try {
      final response = await http.post(
        Uri.parse('$_supabaseUrl/functions/v1/ej-ai'),
        headers: {'Content-Type': 'application/json', 'apikey': _publishableKey},
        body: jsonEncode({
          'action': 'generate',
          'model': 'gemini-2.5-flash',
          'systemInstruction': {'parts': [{'text': 'You are Jarvis, the helpful AI assistant inside EJ Nexus. Respond in clear English only. Be concise, accurate, friendly and practical. Do not claim to control device features unless a connected native action actually confirms success.'}]},
          'contents': _messages.map((m) => {'role': m.fromUser ? 'user' : 'model', 'parts': [{'text': m.text}]}).toList(),
          'generationConfig': {'temperature': 0.7, 'maxOutputTokens': 1200},
        }),
      ).timeout(const Duration(seconds: 45));
      final data = jsonDecode(response.body) as Map<String, dynamic>;
      if (response.statusCode < 200 || response.statusCode >= 300) {
        final err = data['error'];
        throw Exception(err is Map ? (err['message'] ?? 'AI service unavailable') : (err ?? 'AI service unavailable'));
      }
      final candidates = data['candidates'] as List? ?? [];
      final parts = candidates.isNotEmpty ? (candidates.first['content']?['parts'] as List? ?? []) : [];
      final answer = parts.map((p) => p['text'] ?? '').join().trim();
      if (answer.isEmpty) throw Exception('Jarvis returned an empty response. Please try again.');
      if (mounted) setState(() => _messages.add(_ChatMessage(answer, false)));
    } catch (e) {
      if (mounted) setState(() => _messages.add(_ChatMessage("I could not connect just now. ${e.toString().replaceFirst('Exception: ', '')}", false)));
    } finally {
      if (mounted) { setState(() => _busy = false); await _saveCurrentSession(); _jumpToBottom(); }
    }
  }

  void _jumpToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) _scroll.animateTo(_scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 220), curve: Curves.easeOut);
    });
  }

  @override
  void dispose() { _input.dispose(); _scroll.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) => Column(children: [
    Padding(
      padding: const EdgeInsets.fromLTRB(16, 17, 12, 8),
      child: Row(children: [
        Container(width: 34, height: 34, decoration: BoxDecoration(shape: BoxShape.circle, color: _accent.withOpacity(.15), border: Border.all(color: _accent.withOpacity(.35))), child: const Icon(Icons.auto_awesome, color: _accent, size: 19)),
        const SizedBox(width: 10),
        const Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('JARVIS  /  CHAT', style: TextStyle(fontWeight: FontWeight.w800, letterSpacing: 1.2)),
          Text('EJ Nexus AI assistant', style: TextStyle(color: Colors.white54, fontSize: 10)),
        ])),
        IconButton(tooltip: 'History', onPressed: _openHistory, icon: const Icon(Icons.history, color: _accent)),
        IconButton(tooltip: 'New chat', onPressed: _newChat, icon: const Icon(Icons.add_comment_outlined, color: _accent)),
      ]),
    ),
    Expanded(child: ListView.builder(
      controller: _scroll,
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
      itemCount: _messages.length,
      itemBuilder: (_, i) {
        final m = _messages[i];
        return Align(
          alignment: m.fromUser ? Alignment.centerRight : Alignment.centerLeft,
          child: Container(
            constraints: const BoxConstraints(maxWidth: 310),
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: m.fromUser ? const Color(0xFF12334A) : _panel,
              borderRadius: BorderRadius.circular(17),
              border: Border.all(color: m.fromUser ? _accent.withOpacity(.28) : Colors.white.withOpacity(.06)),
            ),
            child: Text(m.text, style: const TextStyle(height: 1.45)),
          ),
        );
      },
    )),
    SafeArea(top: false, child: Padding(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
      child: Row(children: [
        Expanded(child: TextField(
          controller: _input,
          minLines: 1, maxLines: 5,
          textInputAction: TextInputAction.newline,
          decoration: const InputDecoration(hintText: 'Message Jarvis…', contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 13)),
          onSubmitted: (_) {},
        )),
        const SizedBox(width: 8),
        IconButton.filled(
          onPressed: _busy ? null : _send,
          icon: const Icon(Icons.arrow_upward),
          style: IconButton.styleFrom(backgroundColor: _accent, foregroundColor: _bg),
        ),
      ]),
    )),
  ]);
}

class AgentCorePage extends StatefulWidget {
  const AgentCorePage({super.key});
  @override
  State<AgentCorePage> createState() => _AgentCorePageState();
}

class _AgentCorePageState extends State<AgentCorePage> {
  final _client = Supabase.instance.client;
  final _memory = TextEditingController();
  final _question = TextEditingController();
  final _jobTitle = TextEditingController();
  final _jobInstructions = TextEditingController();
  String _memoryType = 'fact', _independence = 'high', _calling = 'important';
  bool _autonomous = true, _loading = true, _busy = false;
  String? _error, _answer;
  List<Map<String,dynamic>> _memories = [], _jobs = [];
  bool get _connected => _client.auth.currentSession != null;

  @override
  void initState() { super.initState(); _load(); }

  Future<String> _captchaToken() async {
    final done = Completer<String>();
    final controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel('EJCaptcha', onMessageReceived: (m) {
        if (!done.isCompleted) done.complete(m.message);
      })
      ..setNavigationDelegate(NavigationDelegate(onWebResourceError: (e) {
        if (!done.isCompleted && e.isForMainFrame == true) done.completeError(Exception('Security check failed to load.'));
      }));
    const key = 'e76c52fa-ed10-486e-a5e2-148a03206214';
    final html = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><script src="https://js.hcaptcha.com/1/api.js?render=explicit" async defer></script><style>body{margin:0;background:#07152b;color:white;font:16px Arial;display:grid;place-items:center;min-height:100vh}#c{max-width:100%}</style></head><body><div><p>Complete this quick security check to protect EJ Nexus.</p><div id="c"></div></div><script>function ready(){if(window.hcaptcha){hcaptcha.render("c",{sitekey:"' + key + '",callback:function(t){EJCaptcha.postMessage(t)}})}else setTimeout(ready,300)}window.addEventListener("load",ready);</script></body></html>';
    await controller.loadHtmlString(html, baseUrl: 'https://princejoseph2814.github.io');
    return done.future.timeout(const Duration(minutes: 3), onTimeout: () => throw Exception('Security check timed out.'));
  }

  Future<void> _connect() async {
    setState(() { _busy = true; _error = null; });
    try {
      final token = await _captchaToken();
      await _client.auth.signInAnonymously(captchaToken: token, data: {'app':'EJ Nexus','profile_type':'native_device'});
      await _loadData();
    } catch(e) {
      if(mounted)setState(()=>_error=e.toString().replaceFirst('Exception: ',''));
    } finally { if(mounted)setState((){_busy=false;_loading=false;}); }
  }

  Future<Map<String,dynamic>> _request(String action,[Map<String,dynamic> payload=const{}]) async {
    final session=_client.auth.currentSession;
    if(session==null)throw Exception('Connect your private EJ Nexus profile first.');
    final response=await http.post(Uri.parse('$_supabaseUrl/functions/v1/ej-agent'),
      headers:{'Content-Type':'application/json','apikey':_publishableKey,'Authorization':'Bearer '+session.accessToken},
      body:jsonEncode({'action':action,...payload})).timeout(const Duration(seconds:30));
    final data=jsonDecode(response.body) as Map<String,dynamic>;
    if(response.statusCode<200||response.statusCode>=300)throw Exception(data['error']?.toString()??'Agent Core request failed.');
    return data;
  }

  Future<void> _load() async {
    if(!_connected){if(mounted)setState(()=>_loading=false);return;}
    await _loadData();
  }

  Future<void> _loadData() async {
    try {
      final values=await Future.wait([_request('preferences_get'),_request('memory_list'),_request('list')]);
      final p=values[0]['preferences'] as Map<String,dynamic>? ?? {};
      if(!mounted)return;
      setState((){
        _independence=p['independence']?.toString()??'high';
        _calling=p['calling_preference']?.toString()??'important';
        _autonomous=p['autonomous_enabled']!=false;
        _memories=(values[1]['memories'] as List? ?? []).map((x)=>Map<String,dynamic>.from(x as Map)).toList();
        _jobs=(values[2]['jobs'] as List? ?? []).map((x)=>Map<String,dynamic>.from(x as Map)).toList();
        _error=null;
      });
    } catch(e){if(mounted)setState(()=>_error=e.toString().replaceFirst('Exception: ',''));}
    finally{if(mounted)setState(()=>_loading=false);}
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(()=>_busy=true);
    try{await action();if(mounted)setState(()=>_error=null);}
    catch(e){if(mounted)setState(()=>_error=e.toString().replaceFirst('Exception: ',''));}
    finally{if(mounted)setState(()=>_busy=false);}
  }

  Future<void> _savePreferences()=>_run(() async {
    await _request('preferences_save',{'independence':_independence,'calling_preference':_calling,'autonomous_enabled':_autonomous});
    if(mounted)ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Agent Core preferences saved.')));
  });

  Future<void> _saveMemory()=>_run(() async {
    if(_memory.text.trim().isEmpty)return;
    await _request('memory_save',{'content':_memory.text.trim(),'memory_type':_memoryType});
    _memory.clear();final r=await _request('memory_list');
    if(mounted)setState(()=>_memories=(r['memories'] as List? ?? []).map((x)=>Map<String,dynamic>.from(x as Map)).toList());
  });

  Future<void> _deleteMemory(String id)=>_run(() async {
    await _request('memory_delete',{'id':id});final r=await _request('memory_list');
    if(mounted)setState(()=>_memories=(r['memories'] as List? ?? []).map((x)=>Map<String,dynamic>.from(x as Map)).toList());
  });

  Future<void> _think()=>_run(() async {
    if(_question.text.trim().isEmpty)return;
    final r=await _request('think',{'question':_question.text.trim(),'context':'Native EJ Nexus app workspace.'});
    if(mounted)setState(()=>_answer=r['answer']?.toString()??'Jarvis returned no answer.');
  });

  Future<void> _createJob()=>_run(() async {
    if(_jobTitle.text.trim().isEmpty||_jobInstructions.text.trim().isEmpty)return;
    await _request('create',{'title':_jobTitle.text.trim(),'instructions':_jobInstructions.text.trim(),'job_type':'task','due_at':DateTime.now().toUtc().toIso8601String()});
    _jobTitle.clear();_jobInstructions.clear();final r=await _request('list');
    if(mounted)setState(()=>_jobs=(r['jobs'] as List? ?? []).map((x)=>Map<String,dynamic>.from(x as Map)).toList());
  });

  Future<void> _deleteJob(String id)=>_run(() async {
    await _request('delete',{'id':id});final r=await _request('list');
    if(mounted)setState(()=>_jobs=(r['jobs'] as List? ?? []).map((x)=>Map<String,dynamic>.from(x as Map)).toList());
  });

  Widget _sectionCard(String heading,Widget child)=>Container(
    margin:const EdgeInsets.only(bottom:12),padding:const EdgeInsets.all(15),
    decoration:BoxDecoration(color:const Color(0xCC0A1A35),borderRadius:BorderRadius.circular(15),border:Border.all(color:_accent.withOpacity(.2))),
    child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      Text(heading.toUpperCase(),style:const TextStyle(color:_accent,fontSize:10,letterSpacing:1.6,fontWeight:FontWeight.w800)),
      const SizedBox(height:12),child
    ]));

  Widget _field(TextEditingController c,String hint,{int lines=1})=>TextField(controller:c,maxLines:lines,decoration:InputDecoration(hintText:hint));

  Widget _select(String value,List<String> values,ValueChanged<String?> changed)=>DropdownButtonFormField<String>(
    value:value,dropdownColor:const Color(0xFF07152B),
    items:values.map((v)=>DropdownMenuItem(value:v,child:Text(v,style:const TextStyle(fontSize:13)))).toList(),onChanged:changed);

  @override
  void dispose(){_memory.dispose();_question.dispose();_jobTitle.dispose();_jobInstructions.dispose();super.dispose();}

  @override
  Widget build(BuildContext context){
    if(_loading)return const Center(child:CircularProgressIndicator(color:_accent));
    if(!_connected)return ListView(padding:const EdgeInsets.all(18),children:[
      const _PageHeader(title:'Agent Core',subtitle:'Your private Jarvis intelligence profile'),
      const SizedBox(height:18),
      _sectionCard('Private profile',const Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        Icon(Icons.shield_outlined,color:_accent,size:30),SizedBox(height:10),
        Text('Connect a private device profile to activate saved memory, reasoning, preferences and background tasks.',style:TextStyle(color:Colors.white70,height:1.5)),
        SizedBox(height:8),Text('No email, password or personal details are required. A quick security check protects profile creation.',style:TextStyle(color:Colors.white54,fontSize:12,height:1.45))
      ])),
      if(_error!=null)Text(_error!,style:const TextStyle(color:Colors.redAccent)),
      FilledButton.icon(onPressed:_busy?null:_connect,icon:const Icon(Icons.lock_open),label:Text(_busy?'Connecting…':'Connect Jarvis profile'))
    ]);
    return ListView(padding:const EdgeInsets.fromLTRB(16,18,16,100),children:[
      const _PageHeader(title:'Agent Core',subtitle:'Jarvis intelligence · memory · background work'),
      const SizedBox(height:12),
      Row(children:[const Icon(Icons.verified_user,color:_accent,size:17),const SizedBox(width:8),const Expanded(child:Text('Private device profile connected',style:TextStyle(color:_accent,fontSize:12))),TextButton(onPressed:()=>_run(() async{await _client.auth.signOut();if(mounted)setState(()=>_memories=[]);}),child:const Text('Sign out'))]),
      if(_error!=null)Container(margin:const EdgeInsets.only(bottom:10),padding:const EdgeInsets.all(10),decoration:BoxDecoration(color:Colors.red.withOpacity(.1),borderRadius:BorderRadius.circular(10)),child:Text(_error!,style:const TextStyle(color:Colors.redAccent,fontSize:12))),
      _sectionCard('Intelligence preferences',Column(children:[
        _select(_independence,['limited','high','maximum'],(v)=>setState(()=>_independence=v??'high')),
        const SizedBox(height:9),_select(_calling,['important','anytime','scheduled'],(v)=>setState(()=>_calling=v??'important')),
        SwitchListTile(contentPadding:EdgeInsets.zero,title:const Text('Proactive planning',style:TextStyle(fontSize:13)),subtitle:const Text('Allow Jarvis to plan around saved tasks',style:TextStyle(fontSize:11,color:Colors.white54)),value:_autonomous,onChanged:(v)=>setState(()=>_autonomous=v),activeColor:_accent),
        SizedBox(width:double.infinity,child:FilledButton.icon(onPressed:_busy?null:_savePreferences,icon:const Icon(Icons.save_outlined),label:const Text('Save preferences')))
      ])),
      _sectionCard('Think with Jarvis',Column(children:[
        _field(_question,'Ask Jarvis to reason through a goal or decision…',lines:3),
        const SizedBox(height:8),SizedBox(width:double.infinity,child:FilledButton.icon(onPressed:_busy?null:_think,icon:const Icon(Icons.psychology_alt),label:const Text('Think with Jarvis'))),
        if(_answer!=null)Container(width:double.infinity,margin:const EdgeInsets.only(top:12),padding:const EdgeInsets.all(12),decoration:BoxDecoration(color:_panel,borderRadius:BorderRadius.circular(12)),child:Text(_answer!,style:const TextStyle(height:1.5,color:Colors.white70)))
      ])),
      _sectionCard('Long-term memory',Column(children:[
        _field(_memory,'What should Jarvis remember?',lines:2),
        const SizedBox(height:8),_select(_memoryType,['fact','preference','goal','project','context'],(v)=>setState(()=>_memoryType=v??'fact')),
        const SizedBox(height:8),SizedBox(width:double.infinity,child:FilledButton.icon(onPressed:_busy?null:_saveMemory,icon:const Icon(Icons.bookmark_add_outlined),label:const Text('Save memory'))),
        const SizedBox(height:8),
        if(_memories.isEmpty)const Text('No saved memories yet.',style:TextStyle(color:Colors.white54,fontSize:12)),
        for(final m in _memories)ListTile(contentPadding:EdgeInsets.zero,title:Text(m['content']?.toString()??'',style:const TextStyle(fontSize:12)),subtitle:Text((m['memory_type']??'fact').toString()+' · importance '+(m['importance']??3).toString(),style:const TextStyle(color:Colors.white54,fontSize:10)),trailing:IconButton(icon:const Icon(Icons.delete_outline,color:Colors.redAccent),onPressed:_busy?null:()=>_deleteMemory(m['id'].toString())))
      ])),
      _sectionCard('Background tasks',Column(children:[
        _field(_jobTitle,'Task title'),const SizedBox(height:8),_field(_jobInstructions,'What should Jarvis do?',lines:2),
        const SizedBox(height:8),SizedBox(width:double.infinity,child:FilledButton.icon(onPressed:_busy?null:_createJob,icon:const Icon(Icons.add_task),label:const Text('Add background task'))),
        const SizedBox(height:8),
        if(_jobs.isEmpty)const Text('No background tasks yet.',style:TextStyle(color:Colors.white54,fontSize:12)),
        for(final j in _jobs)ListTile(contentPadding:EdgeInsets.zero,title:Text(j['title']?.toString()??'',style:const TextStyle(fontSize:12)),subtitle:Text((j['status']??'pending').toString()+' · '+(j['job_type']??'task').toString(),style:const TextStyle(color:Colors.white54,fontSize:10)),trailing:IconButton(icon:const Icon(Icons.delete_outline,color:Colors.redAccent),onPressed:_busy?null:()=>_deleteJob(j['id'].toString())))
      ])),
      const Text('Background execution depends on the server worker and Android network availability. Saving a task does not guarantee an immediate phone notification.',style:TextStyle(color:Colors.white38,fontSize:10,height:1.4))
    ]);
  }
}

class _FeatureLine extends StatelessWidget {
  final String text;
  const _FeatureLine(this.text);
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.only(top: 9), child: Row(children: [const Icon(Icons.check_circle_outline, color: _accent, size: 17), const SizedBox(width: 9), Expanded(child: Text(text, style: const TextStyle(color: Colors.white70)))]));
}

const Map<String, List<String>> _studyTopics = {
'Mathematics':['Number bases','Fractions, decimals and percentages','Indices and logarithms','Sets','Algebraic expressions','Linear equations and inequalities','Simultaneous equations','Quadratic equations','Variation','Sequences and series','Geometry','Mensuration','Trigonometry','Coordinate geometry','Statistics','Probability','Vectors','Differentiation','Integration'],
'English Language':['Lexis and structure','Synonyms and antonyms','Sentence interpretation','Idioms and figurative expressions','Concord','Tenses','Parts of speech','Clauses and phrases','Question tags','Punctuation','Oral English','Vowels and consonants','Stress and intonation','Comprehension','Summary writing','Essay writing','Formal and informal letters'],
'Physics':['Measurements and units','Motion','Scalars and vectors','Force and equilibrium','Work, energy and power','Simple machines','Pressure','Heat and temperature','Waves','Sound','Light and optics','Electricity','Magnetism','Electromagnetic induction','Atomic physics','Radioactivity','Electronics'],
'Chemistry':['Particulate nature of matter','Atomic structure','Periodic table','Chemical bonding','Chemical equations','Mole concept','Gas laws','Acids, bases and salts','Oxidation and reduction','Electrolysis','Rates of reaction','Chemical equilibrium','Organic chemistry','Hydrocarbons','Metals and their compounds','Fats and oils','Hydrogenation'],
'Biology':['Cell structure and organisation','Nutrition','Transport systems','Respiration','Excretion','Coordination and control','Reproduction','Growth','Genetics and heredity','Evolution','Ecology','Food chains and webs','Microorganisms','Classification','Adaptation','Conservation'],
'Economics':['Basic economic concepts','Demand and supply','Elasticity','Production','Factors of production','Division of labour','Market structures','National income','Money and banking','Inflation','Public finance','International trade','Balance of payments','Economic growth and development','Comparative advantage'],
'Government':['Meaning and scope of government','Basic concepts of government','Constitution','Rule of law','Separation of powers','Arms of government','Citizenship','Political parties','Electoral systems','Public opinion','Public administration','Local government','Federalism','Nigerian political development','Foreign policy','International organisations'],
'Commerce':['Meaning and scope of commerce','Trade','Home trade','Foreign trade','Aids to trade','Transportation','Communication','Warehousing','Insurance','Banking','Advertising','Business units','Consumer protection','Documents used in trade'],
'Accounting':['Introduction to accounting','Accounting principles','Double-entry bookkeeping','Source documents','Books of original entry','Ledger accounts','Trial balance','Cash book','Bank reconciliation','Depreciation','Control accounts','Final accounts','Partnership accounts','Company accounts','Ratio analysis'],
'Geography':['The earth and solar system','Latitude and longitude','Weather and climate','Rocks','Relief and landforms','Drainage','Vegetation','Soils','Population','Settlement','Agriculture','Mining','Manufacturing','Transportation','Map reading','Environmental resources'],
'Literature in English':['Literary genres','Elements of prose','Elements of drama','Elements of poetry','Plot and setting','Characterisation','Themes and motifs','Figures of speech','Diction and tone','Literary appreciation','African literature','Non-African literature'],
'Computer Studies':['Computer fundamentals','Computer hardware','Computer software','Data representation','Input and output devices','Storage devices','Operating systems','Word processing','Spreadsheets','Database systems','Computer networks','Internet and web','Programming concepts','Cybersecurity','ICT ethics'],
'Basic Science':['Living and non-living things','The human body','Nutrition and health','Matter','Energy','Force and motion','Simple machines','Air and water','Environment','Soil','Plants and animals','Reproduction','Electricity and magnetism','Safety and first aid'],
'Social Studies':['Family and socialisation','Culture','Social groups','Social values','Human rights','Drug abuse','Conflict and cooperation','National consciousness','National unity','National integration','Political apathy','Population','Social problems','Responsible citizenship'],
'Civic Education':['Values','Citizenship','Duties and obligations','Human rights','Rule of law','Democracy','Constitution','National symbols','National consciousness','National unity','Public service','Corruption','Political participation','Peace and conflict resolution'],
'Agricultural Science':['Meaning and importance of agriculture','Types of farming','Farm tools and machinery','Soil formation','Soil properties','Soil fertility','Crop production','Crop pests and diseases','Animal production','Livestock management','Agricultural economics','Farm records','Agricultural extension','Fisheries','Forestry']
};


class StudyPage extends StatefulWidget {
 const StudyPage({super.key});
 @override State<StudyPage> createState()=>_StudyPageState();
}
class _StudyPageState extends State<StudyPage> {
 static const subjects=['Mathematics','English Language','Physics','Chemistry','Biology','Economics','Government','Commerce','Accounting','Geography','Literature in English','Computer Studies','Basic Science','Social Studies','Civic Education','Agricultural Science'];
 String? subject; String topic='All Topics'; String mode='quiz'; String level='JAMB/WAEC standard'; String exam='JAMB';
 int count=10,index=0; bool loading=false,revealed=false; String? error; String title='';
 List<Map<String,dynamic>> items=[]; final Map<int,int> answers={};
 List<String> get topics=>subject==null?const[]:(_studyTopics[subject]??const[]);

 Future<void> create() async {
  if(subject==null){setState(()=>error='Choose a subject first.');return;}
  setState(() { loading=true; error=null; items=[]; index=0; revealed=false; answers.clear(); });
  final kind=mode=='flashcards'?'flashcards':mode=='notes'?'study notes':mode=='practice'?'short-answer practice questions':'multiple-choice quiz';
  final schema=mode=='flashcards'?'Return ONLY JSON: {"title":"...","items":[{"front":"term or question","back":"clear answer"}]}.':
   mode=='notes'?'Return ONLY JSON: {"title":"...","sections":[{"heading":"...","body":"..."}]}.':
   mode=='practice'?'Return ONLY JSON: {"title":"...","items":[{"question":"...","answer":"...","explanation":"..."}]}.':
   'Return ONLY JSON: {"title":"...","items":[{"question":"...","options":["A. ...","B. ...","C. ...","D. ..."],"answer":0,"explanation":"..."}]}. answer is zero-based.';
  final prompt='Create exactly $count $kind for $subject on "$topic". Difficulty: $level. Exam style: $exam. For All Topics cover the subject syllabus broadly. Use clear simple English, accurate exam-standard content, no duplicate questions. $schema';
  try {
   final response=await http.post(Uri.parse('$_supabaseUrl/functions/v1/ej-ai'),
    headers:{'Content-Type':'application/json','apikey':_publishableKey},
    body:jsonEncode({'action':'generate','model':'gemini-2.5-flash',
     'systemInstruction':{'parts':[{'text':'You are an expert Nigerian secondary-school and JAMB/WAEC tutor. Use clear, simple English. Return valid JSON only.'}]},
     'contents':[{'role':'user','parts':[{'text':prompt}]}],
     'generationConfig':{'temperature':0.45,'maxOutputTokens':8192,'responseMimeType':'application/json'}})
   ).timeout(const Duration(seconds:90));
   final data=jsonDecode(response.body) as Map<String,dynamic>;
   if(response.statusCode<200||response.statusCode>=300){final err=data['error'];throw Exception(err is Map?(err['message']??'Study service unavailable'):(err??'Study service unavailable'));}
   final candidates=data['candidates'] as List? ?? [];
   final parts=candidates.isNotEmpty?(candidates.first['content']?['parts'] as List? ?? []):[];
   final raw=parts.map((p)=>p['text']??'').join().trim();
   final parsed=jsonDecode(raw) as Map<String,dynamic>;
   final list=(mode=='notes'?parsed['sections']:parsed['items']) as List? ?? [];
   if(list.isEmpty)throw Exception('Jarvis returned an empty activity. Please try again.');
   setState(() { title=parsed['title']?.toString()??'$subject · $topic'; items=list.map((x)=>Map<String,dynamic>.from(x as Map)).toList(); });
  } catch(e){setState(()=>error=e.toString().replaceFirst('Exception: ',''));}
  finally{if(mounted)setState(()=>loading=false);}
 }

 Future<void> saveDeck() async {
  if(mode!='flashcards'||items.isEmpty)return;
  final prefs=await SharedPreferences.getInstance();
  final decks=jsonDecode(prefs.getString('ej_nexus_study_decks')??'[]') as List;
  decks.insert(0,{'title':title,'subject':subject,'topic':topic,'items':items});
  await prefs.setString('ej_nexus_study_decks',jsonEncode(decks.take(30).toList()));
  if(mounted)ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Flashcard deck saved on this device.')));
 }

 Widget modeButton(String v,String label,IconData icon){
  final active=mode==v;
  return Expanded(child:Padding(padding:const EdgeInsets.only(right:5),child:OutlinedButton.icon(
   onPressed:loading?null:()=>setState(()=>mode=v),icon:Icon(icon,size:14),label:Text(label,style:const TextStyle(fontSize:10)),
   style:OutlinedButton.styleFrom(foregroundColor:active?_accent:Colors.white70,side:BorderSide(color:active?_accent:Colors.white24),backgroundColor:active?_accent.withOpacity(.1):Colors.transparent,padding:const EdgeInsets.symmetric(horizontal:2,vertical:10))
  )));
 }

 Widget activity(){
  if(items.isEmpty)return const SizedBox.shrink();
  if(mode=='notes')return Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
   Text(title,style:const TextStyle(fontSize:18,fontWeight:FontWeight.w800)),const SizedBox(height:10),
   for(final section in items)Container(width:double.infinity,margin:const EdgeInsets.only(bottom:9),padding:const EdgeInsets.all(14),
    decoration:BoxDecoration(color:_panel,borderRadius:BorderRadius.circular(14),border:Border.all(color:_accent.withOpacity(.18))),
    child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(section['heading']?.toString()??'',style:const TextStyle(color:_accent,fontWeight:FontWeight.w700)),const SizedBox(height:6),Text(section['body']?.toString()??'',style:const TextStyle(height:1.5,color:Colors.white70))]))
  ]);
  final item=items[index]; final flash=mode=='flashcards'; final practice=mode=='practice';
  final opts=item['options'] is List?item['options'] as List:const[];
  final answerIndex=item['answer'] is num?(item['answer'] as num).toInt():0;
  final correct=answerIndex>=0&&answerIndex<opts.length?opts[answerIndex].toString():'';
  return Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
   Row(children:[Expanded(child:Text(title,style:const TextStyle(fontSize:17,fontWeight:FontWeight.w800))),Text((index+1).toString()+'/'+items.length.toString(),style:const TextStyle(color:_accent,fontWeight:FontWeight.w700))]),
   const SizedBox(height:12),
   Container(width:double.infinity,padding:const EdgeInsets.all(16),
    decoration:BoxDecoration(gradient:LinearGradient(colors:[_accent.withOpacity(.12),_panel]),borderRadius:BorderRadius.circular(16),border:Border.all(color:_accent.withOpacity(.25))),
    child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
     Text(flash?'FLASHCARD':practice?'PRACTICE QUESTION':'QUESTION '+(index+1).toString(),style:const TextStyle(color:_accent,letterSpacing:1.3,fontSize:9,fontWeight:FontWeight.w800)),
     const SizedBox(height:10),Text((flash?item['front']:item['question'])?.toString()??'',style:const TextStyle(fontSize:16,fontWeight:FontWeight.w600,height:1.45)),
     if(!flash&&!practice) ...[const SizedBox(height:12),for(var i=0;i<opts.length;i++)Padding(padding:const EdgeInsets.only(bottom:6),child:SizedBox(width:double.infinity,child:OutlinedButton(
      onPressed:()=>setState(()=>answers[index]=i),
      style:OutlinedButton.styleFrom(alignment:Alignment.centerLeft,foregroundColor:answers[index]==i?_accent:Colors.white,side:BorderSide(color:answers[index]==i?_accent:Colors.white24),backgroundColor:answers[index]==i?_accent.withOpacity(.09):Colors.transparent,padding:const EdgeInsets.all(12)),
      child:Text(opts[i].toString()))))],
     if(revealed) ...[const Divider(color:Colors.white24,height:24),Text(flash?(item['back']?.toString()??''):practice?(item['answer']?.toString()??''):'Correct answer: $correct',style:const TextStyle(color:Color(0xFF7CE8BD),fontWeight:FontWeight.w600,height:1.45)),if(item['explanation']!=null)Padding(padding:const EdgeInsets.only(top:8),child:Text(item['explanation'].toString(),style:const TextStyle(color:Colors.white60,height:1.4)))],
     if(!flash&&!practice&&!revealed&&answers.containsKey(index))Align(alignment:Alignment.centerRight,child:TextButton(onPressed:()=>setState(()=>revealed=true),child:const Text('Check answer')))
    ])),
   const SizedBox(height:10),
   Row(children:[if(flash||practice)OutlinedButton(onPressed:()=>setState(()=>revealed=!revealed),child:Text(revealed?'Hide answer':flash?'Reveal answer':'Show answer')),const Spacer(),TextButton(onPressed:index>0?()=>setState(() { index--; revealed=false; }):null,child:const Text('Previous')),FilledButton(onPressed:index<items.length-1?()=>setState(() { index++; revealed=false; }):null,style:FilledButton.styleFrom(backgroundColor:_accent,foregroundColor:_bg),child:const Text('Next'))]),
   if(flash)Align(alignment:Alignment.centerLeft,child:TextButton.icon(onPressed:saveDeck,icon:const Icon(Icons.bookmark_add_outlined),label:const Text('Save deck')))
  ]);
 }

 @override Widget build(BuildContext context)=>ListView(padding:const EdgeInsets.fromLTRB(16,20,16,100),children:[
  const _PageHeader(title:'Study mode',subtitle:'Learn, practise and test yourself'),
  const SizedBox(height:8),
  Container(padding:const EdgeInsets.all(15),decoration:BoxDecoration(color:_panel,borderRadius:BorderRadius.circular(16),border:Border.all(color:_accent.withOpacity(.2))),
   child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
    const Text('SUBJECT',style:TextStyle(color:_accent,letterSpacing:1.4,fontSize:10,fontWeight:FontWeight.w800)),const SizedBox(height:6),
    DropdownButtonFormField<String>(value:subject,isExpanded:true,decoration:const InputDecoration(hintText:'Choose a subject'),items:subjects.map((s)=>DropdownMenuItem(value:s,child:Text(s))).toList(),onChanged:loading?null:(v)=>setState(() { subject=v; topic='All Topics'; })),
    const SizedBox(height:12),const Text('TOPIC',style:TextStyle(color:_accent,letterSpacing:1.4,fontSize:10,fontWeight:FontWeight.w800)),const SizedBox(height:6),
    DropdownButtonFormField<String>(value:subject==null?null:topic,isExpanded:true,decoration:const InputDecoration(hintText:'Choose a topic'),items:subject==null?const[]:['All Topics',...topics].map((t)=>DropdownMenuItem(value:t,child:Text(t))).toList(),onChanged:loading||subject==null?null:(v)=>setState(()=>topic=v??'All Topics')),
    const SizedBox(height:10),Row(children:[
     Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[const Text('QUESTIONS',style:TextStyle(color:_accent,fontSize:9,letterSpacing:1)),DropdownButton<int>(value:count,isExpanded:true,items:[5,10,15,20,25,30,40,50,60,75,100].map((n)=>DropdownMenuItem(value:n,child:Text('$n'))).toList(),onChanged:loading?null:(v)=>setState(()=>count=v??10))])),
     const SizedBox(width:12),
     Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[const Text('DIFFICULTY',style:TextStyle(color:_accent,fontSize:9,letterSpacing:1)),DropdownButton<String>(value:level,isExpanded:true,items:['JAMB/WAEC standard','Beginner','Intermediate','Advanced'].map((v)=>DropdownMenuItem(value:v,child:Text(v,overflow:TextOverflow.ellipsis))).toList(),onChanged:loading?null:(v)=>setState(()=>level=v??level))]))
    ]),
    DropdownButtonFormField<String>(value:exam,decoration:const InputDecoration(labelText:'Exam style'),items:['JAMB','WAEC','NECO','General school practice'].map((v)=>DropdownMenuItem(value:v,child:Text(v))).toList(),onChanged:loading?null:(v)=>setState(()=>exam=v??exam)),
    const SizedBox(height:12),Row(children:[modeButton('quiz','Quiz',Icons.quiz_outlined),modeButton('flashcards','Cards',Icons.style_outlined),modeButton('notes','Notes',Icons.menu_book_outlined),modeButton('practice','Practice',Icons.edit_note)]),
    const SizedBox(height:10),SizedBox(width:double.infinity,child:FilledButton.icon(onPressed:loading?null:create,icon:loading?const SizedBox(width:16,height:16,child:CircularProgressIndicator(strokeWidth:2,color:_bg)):const Icon(Icons.auto_awesome),label:Text(loading?'Creating activity…':'Create activity'),style:FilledButton.styleFrom(backgroundColor:_accent,foregroundColor:_bg,padding:const EdgeInsets.symmetric(vertical:13)))),
    if(error!=null)Padding(padding:const EdgeInsets.only(top:10),child:Text(error!,style:const TextStyle(color:Color(0xFFFF8196),fontSize:12)))
   ])),
  if(items.isNotEmpty) ...[const SizedBox(height:16),activity()]
 ]);
}


class _PageHeader extends StatelessWidget {
  final String title, subtitle;
  const _PageHeader({required this.title, required this.subtitle});
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(18, 22, 18, 14),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Text('EJ NEXUS  /  NATIVE', style: TextStyle(color: _accent, fontSize: 10, letterSpacing: 2, fontWeight: FontWeight.bold)),
      const SizedBox(height: 12),
      Text(title, style: const TextStyle(fontSize: 25, fontWeight: FontWeight.w800)),
      const SizedBox(height: 5),
      Text(subtitle, style: const TextStyle(color: Colors.white54)),
    ]),
  );
}

class _InfoCard extends StatelessWidget {
  final IconData icon;
  final String title, detail;
  const _InfoCard({required this.icon, required this.title, required this.detail});
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 12),
    padding: const EdgeInsets.all(17),
    decoration: BoxDecoration(color: _panel, borderRadius: BorderRadius.circular(17), border: Border.all(color: Colors.white.withOpacity(.07))),
    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Icon(icon, color: _accent, size: 23),
      const SizedBox(width: 13),
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 6),
        Text(detail, style: const TextStyle(color: Colors.white60, height: 1.4, fontSize: 12)),
      ])),
    ]),
  );
}

class SettingsPage extends StatefulWidget {
  final String name;
  final ValueChanged<String> onNameChanged;
  const SettingsPage({super.key, required this.name, required this.onNameChanged});
  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  late final TextEditingController _name;
  @override
  void initState() { super.initState(); _name = TextEditingController(text: widget.name == 'Commander' ? '' : widget.name); }
  @override
  void didUpdateWidget(covariant SettingsPage oldWidget) { super.didUpdateWidget(oldWidget); if (oldWidget.name != widget.name && _name.text != widget.name) _name.text = widget.name == 'Commander' ? '' : widget.name; }
  Future<void> _save() async {
    final value = _name.text.trim().isEmpty ? 'Commander' : _name.text.trim();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('preferred_name', value);
    widget.onNameChanged(value);
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Display name saved on this device.')));
  }
  @override
  void dispose() { _name.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(18), children: [
    const _PageHeader(title: 'Settings', subtitle: 'Personalise your native EJ Nexus app'),
    const SizedBox(height: 10),
    const Text('PREFERRED NAME', style: TextStyle(color: _accent, letterSpacing: 1.5, fontSize: 10, fontWeight: FontWeight.bold)),
    const SizedBox(height: 9),
    TextField(controller: _name, decoration: const InputDecoration(hintText: 'What should Jarvis call you?')),
    const SizedBox(height: 10),
    FilledButton.icon(onPressed: _save, icon: const Icon(Icons.save_outlined), label: const Text('Save name')),
    const SizedBox(height: 20),
    const _InfoCard(icon: Icons.phonelink_setup, title: 'Native Android permissions', detail: 'Microphone, camera, notifications and background operation will be requested only when their features are enabled.'),
    const _InfoCard(icon: Icons.security, title: 'Privacy', detail: 'Provider secrets remain on the EJ Nexus server. This app uses the public Supabase publishable key for its AI gateway.'),
    const _InfoCard(icon: Icons.info_outline, title: 'Build status', detail: 'Early native foundation. Not yet a complete replacement for the existing web app.'),
  ]);
}
