import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

const _supabaseUrl = 'https://fuyhihdqzjydqdpzntkp.supabase.co';
const _publishableKey = 'sb_publishable_tMujSlPno6v5MRvHScWBMw_YyvI_HjX';
const _accent = Color(0xFF5AB4FF);
const _bg = Color(0xFF020817);
const _panel = Color(0xFF0E224E);

void main() => runApp(const EjNexusApp());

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
  final List<_ChatMessage> _messages = [
    const _ChatMessage('EJ Nexus native interface is online. How can I help?', false),
  ];
  bool _busy = false;

  Future<void> _send() async {
    final prompt = _input.text.trim();
    if (prompt.isEmpty || _busy) return;
    setState(() { _messages.add(_ChatMessage(prompt, true)); _busy = true; });
    _input.clear();
    _jumpToBottom();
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
      if (mounted) { setState(() => _busy = false); _jumpToBottom(); }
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
    const _PageHeader(title: 'Jarvis Chat', subtitle: 'Native AI conversation'),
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

class AgentCorePage extends StatelessWidget {
  const AgentCorePage({super.key});
  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(18), children: [
    const _PageHeader(title: 'Agent Core', subtitle: 'Jarvis intelligence system'),
    const SizedBox(height: 18),
    Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(color: _panel, borderRadius: BorderRadius.circular(20), border: Border.all(color: _accent.withOpacity(.22))),
      child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Icon(Icons.psychology_alt, color: _accent), SizedBox(width: 10), Text('INTELLIGENCE CORE', style: TextStyle(letterSpacing: 1.6, fontWeight: FontWeight.bold))]),
        SizedBox(height: 14),
        Text('The native reasoning workspace is being connected to your existing Agent Core services.', style: TextStyle(height: 1.5, color: Colors.white70)),
        SizedBox(height: 12),
        _FeatureLine('Understand requests and context'),
        _FeatureLine('Plan multi-step tasks'),
        _FeatureLine('Use long-term memory securely'),
        _FeatureLine('Track background work and outcomes'),
      ]),
    ),
    const SizedBox(height: 14),
    const _InfoCard(icon: Icons.lock_outline, title: 'Private profile migration', detail: 'Your existing device profile and saved memories will be connected after the native sign-in flow is integrated. No browser storage will be copied without your permission.'),
    const _InfoCard(icon: Icons.auto_awesome, title: 'Next intelligence milestone', detail: 'Connect native chat to Agent Core reasoning, then add planning, memory and approved native actions.'),
  ]);
}

class _FeatureLine extends StatelessWidget {
  final String text;
  const _FeatureLine(this.text);
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.only(top: 9), child: Row(children: [const Icon(Icons.check_circle_outline, color: _accent, size: 17), const SizedBox(width: 9), Expanded(child: Text(text, style: const TextStyle(color: Colors.white70)))]));
}

class StudyPage extends StatelessWidget {
  const StudyPage({super.key});
  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(18), children: const [
    _PageHeader(title: 'Study Hub', subtitle: 'Your learning command centre'),
    SizedBox(height: 18),
    _InfoCard(icon: Icons.quiz_outlined, title: 'CBT Practice', detail: 'Interactive quizzes and exam practice are planned for the native edition.'),
    _InfoCard(icon: Icons.style_outlined, title: 'Flashcards', detail: 'Native swipeable flashcards with reveal and review controls.'),
    _InfoCard(icon: Icons.document_scanner_outlined, title: 'Scan questions', detail: 'Camera and document scanning will use Android permissions and native capture.'),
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
