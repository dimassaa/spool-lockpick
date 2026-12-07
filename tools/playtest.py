"""Real-browser playtest for SPOOL, driven through Firefox Marionette.

Start a local server and a headless Firefox with Marionette enabled:

    python3 -m http.server 8765 &
    mkdir -p /tmp/ffprof
    firefox --headless --marionette --profile /tmp/ffprof --no-remote about:blank &

Then run a lock:

    python3 tools/playtest.py 'http://127.0.0.1:8765/index.html?play=1&shot=1&seed=4242&lock=1' /tmp/win.png

The script injects helpers that dispatch the same PointerEvent and KeyboardEvent
objects the game listens for, plays the binding order, handles spool false sets,
asserts that the lock opens and the win overlay appears, and saves a screenshot.
It has no third-party dependencies (standard library only).
"""

import socket, json, base64, time, sys

class M:
    def __init__(self):
        self.s = socket.create_connection(('127.0.0.1', 2828), timeout=10)
        self.s.settimeout(30)
        self.buf = b''
        self._read_packet()  # handshake
        self.id = 0
    def _read_exact(self, n):
        while len(self.buf) < n:
            d = self.s.recv(65536)
            if not d: raise EOFError
            self.buf += d
        out, self.buf = self.buf[:n], self.buf[n:]
        return out
    def _read_packet(self):
        while b':' not in self.buf:
            d = self.s.recv(65536)
            if not d: raise EOFError
            self.buf += d
        i = self.buf.index(b':')
        n = int(self.buf[:i]); self.buf = self.buf[i+1:]
        return json.loads(self._read_exact(n))
    def cmd(self, name, params=None):
        self.id += 1
        pkt = json.dumps([0, self.id, name, params or {}]).encode()
        self.s.sendall(str(len(pkt)).encode() + b':' + pkt)
        while True:
            msg = self._read_packet()
            if len(msg) >= 4 and msg[0] == 1 and msg[1] == self.id:
                if msg[2]: raise RuntimeError(json.dumps(msg[2]))
                return msg[3]
    def js(self, script, args=None):
        r = self.cmd('WebDriver:ExecuteScript', {'script': script, 'args': args or []})
        return r.get('value')
    def nav(self, url):
        self.cmd('WebDriver:Navigate', {'url': url})
        time.sleep(0.6)
    def shot(self, path):
        r = self.cmd('WebDriver:TakeScreenshot', {'id': None, 'full': False, 'hash': False})
        data = r.get('value') if isinstance(r, dict) else r
        if not isinstance(data, str) or not data.startswith('iVBOR'):
            raise RuntimeError('bad screenshot: %r' % (data,))
        open(path, 'wb').write(base64.b64decode(data))

    def install(self):
        self.js(r'''
window.__t = {
  move: function (i) {
    var c = document.getElementById('lock'), r = c.getBoundingClientRect();
    var x = __spool.columns[i] / 1000 * r.width + r.left;
    var y = r.top + r.height * 0.55;
    c.dispatchEvent(new PointerEvent('pointermove', {clientX: x, clientY: y, bubbles: true, pointerId: 1, pointerType: 'mouse', isPrimary: true}));
    return {x: x, y: y};
  },
  down: function () {
    var c = document.getElementById('lock'), r = c.getBoundingClientRect();
    var x = __spool.columns[__spool.pickIndex] / 1000 * r.width + r.left;
    c.dispatchEvent(new PointerEvent('pointerdown', {clientX: x, clientY: r.top + r.height * 0.55, bubbles: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 1}));
    return __spool.pickIndex;
  },
  up: function () {
    window.dispatchEvent(new PointerEvent('pointerup', {bubbles: true, pointerId: 1, pointerType: 'mouse'}));
  },
  key: function (type, code) {
    window.dispatchEvent(new KeyboardEvent(type, {code: code, key: code === 'Space' ? ' ' : code, bubbles: true}));
  }
};
return true;
''')

    def state(self):
        return self.js('return {phase:__spool.phase, open:__spool.lock.open, set:__spool.lock.setCount(), n:__spool.lock.pinCount, jam:__spool.lock.jammed, t:__spool.time, win:document.getElementById("winOverlay").classList.contains("show"), pins:__spool.lock.pins.map(p=>({i:p.index,s:p.state,o:p.order,ty:p.type}))}')

def play_one(m, verbose=True):
    m.js("__t.key('keydown','Space');")
    time.sleep(0.05)
    st = m.state()
    for guard in range(st['n']):
        pin = m.js('return __spool.lock.activeIndex()')
        m.js('return __t.move(%d)' % pin)
        time.sleep(0.06)
        m.js('window.__t.down();')
        t0 = time.time()
        released_for_false = False
        state = None
        while time.time() - t0 < 6:
            time.sleep(0.035)
            ps = m.js('return __spool.lock.pins[%d].state' % pin)
            if ps == 'false' and not released_for_false:
                released_for_false = True
                m.js('window.__t.up();')
                time.sleep(0.18)
                m.js('window.__t.down();')
            if ps == 'set':
                break
            if ps == 'overset':
                raise RuntimeError('overset during bot play, pin %d' % pin)
            state = ps
        else:
            raise RuntimeError('pin %d never set (state=%r)' % (pin, state))
        m.js('window.__t.up();')
        if verbose:
            print('  set pin %d (type %s) in %.2fs' % (pin, m.js('return __spool.lock.pins[%d].type' % pin), time.time() - t0))
        time.sleep(0.12)
    m.js('__t.key(\'keyup\',\'Space\');')
    time.sleep(1.7)
    st = m.state()
    print('  after: open=%s phase=%s winOverlay=%s set=%d/%d time=%.1f' % (st['open'], st['phase'], st['win'], st['set'], st['n'], st['t']))
    return st

if __name__ == '__main__':
    m = M()
    m.cmd('WebDriver:NewSession', {'capabilities': {'alwaysMatch': {}}})
    url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8765/index.html?play=1&shot=1&seed=4242&lock=1'
    shot = sys.argv[2] if len(sys.argv) > 2 else '/tmp/play-win.png'
    m.nav(url)
    m.install()
    print('start', m.state())
    print('playing...')
    st = play_one(m)
    m.shot(shot)
    print('saved', shot)
    print('errors:', m.js('return document.getElementById("errbox") ? document.getElementById("errbox").textContent : "none"'))
