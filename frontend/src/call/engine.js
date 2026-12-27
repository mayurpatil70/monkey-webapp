import { api } from '../api.js';

const CONNECT_LIMIT_MS = 20_000;
const MAX_VIDEO_BITRATE = 800_000;

/**
 * Runs one person's side of the service: the live link to our server and the direct
 * video call to the current stranger. It has no React in it. Chat.jsx listens for changes.
 *
 * phase: idle | waiting | connecting | live | left | closed
 */
export class CallEngine {
  constructor(stream) {
    this.stream = stream;
    this.listeners = new Set();
    this.state = {
      phase: 'idle', peer: null, remote: null, messages: [], online: null, notice: '', closedReason: '', linked: false,
      peerTyping: false,
    };
    this.search = { interests: [], country: '' };
    this.wanting = false;
    this.disposed = false;
    this.retry = 0;
    this.openSocket();
    document.addEventListener('visibilitychange', this.markSeen);
    this.pinger = setInterval(() => this.send({ type: 'ping' }), 25_000);
  }

  subscribe = (fn) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  snapshot = () => this.state;

  set(patch) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  // --- what the buttons do -------------------------------------------------

  async start(search) {
    this.search = search ?? this.search;
    this.wanting = true;
    this.set({ notice: '' });
    this.find();
  }

  next() {
    this.wanting = true;
    this.find('next');
  }

  stop() {
    this.wanting = false;
    this.endPeer();
    this.send({ type: 'leave' });
    this.set({ phase: 'idle', peer: null, messages: [], notice: '' });
  }

  say(text) {
    const clean = text.trim().slice(0, 500);
    if (!clean || !this.state.peer) return;
    const id = crypto.randomUUID();
    this.send({ type: 'chat', matchId: this.state.peer.matchId, id, text: clean });
    this.addMessage({ id, from: 'me', text: clean, status: 'sent' });
    this.typingSentAt = 0;
  }

  /** Tells the other person we are writing, at most every two seconds. */
  typing() {
    if (!this.state.peer || Date.now() - (this.typingSentAt ?? 0) < 2000) return;
    this.typingSentAt = Date.now();
    this.send({ type: 'typing', matchId: this.state.peer.matchId });
  }

  /** Marks the newest message from the other person as seen, only while this page is visible. */
  markSeen = () => {
    if (document.hidden || !this.state.peer) return;
    const newest = this.state.messages.findLast((m) => m.from === 'them');
    if (!newest || newest.id === this.seenId) return;
    this.seenId = newest.id;
    this.send({ type: 'seen', matchId: this.state.peer.matchId, id: newest.id });
  };

  setTrack(kind, on) {
    this.stream.getTracks().filter((t) => t.kind === kind).forEach((t) => (t.enabled = on));
  }

  async flipCamera() {
    const old = this.stream.getVideoTracks()[0];
    const facing = old.getSettings().facingMode === 'environment' ? 'user' : 'environment';
    const enabled = old.enabled;
    // Phones allow only one camera at a time, so the old one must stop first.
    old.stop();
    this.stream.removeTrack(old);
    let fresh;
    try {
      fresh = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } });
    } catch {
      fresh = await navigator.mediaDevices.getUserMedia({ video: true });
    }
    const track = fresh.getVideoTracks()[0];
    if (this.disposed) return track.stop();
    track.enabled = enabled;
    this.stream.addTrack(track);
    await this.pc?.getSenders().find((s) => s.track?.kind === 'video' || s === this.videoSender)?.replaceTrack(track);
  }

  /** Ends the current call after a report or block. The server has already told the other side. */
  drop(notice) {
    this.endPeer();
    this.set({ phase: 'left', peer: null, notice });
    this.searchSoon();
  }

  dispose() {
    this.endPeer();
    this.disposed = true;
    clearInterval(this.pinger);
    document.removeEventListener('visibilitychange', this.markSeen);
    clearTimeout(this.reconnectTimer);
    clearTimeout(this.searchTimer);
    this.ws?.close();
    this.stream.getTracks().forEach((t) => t.stop());
  }

  // --- link to our server --------------------------------------------------

  openSocket() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.set({ linked: true, notice: '' });
      if (this.wanting && !this.pc) this.find();
    };
    ws.onmessage = (e) => this.receive(JSON.parse(e.data));
    ws.onclose = async () => {
      if (this.disposed || this.ws !== ws || this.state.phase === 'closed') return;
      this.endPeer();
      this.set({ linked: false, peer: null, phase: this.wanting ? 'waiting' : 'idle', notice: 'Reconnecting…' });
      // A refused link looks the same as a bad network, so check whether we are still logged in.
      try {
        await api('GET', '/api/me');
      } catch (err) {
        if (err.status === 401) return this.set({ phase: 'closed', closedReason: 'loggedOut' });
        if (err.status === 451) return this.set({ phase: 'closed', closedReason: 'country' });
      }
      if (this.disposed) return;
      this.reconnectTimer = setTimeout(() => this.openSocket(), Math.min(15_000, 1000 * 2 ** this.retry++));
    };
  }

  send(message) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  async find(type = 'find') {
    clearTimeout(this.searchTimer);
    this.endPeer();
    this.set({ phase: 'waiting', peer: null, messages: [], notice: this.state.linked ? '' : 'Reconnecting…' });
    try {
      await this.loadIce();
    } catch (e) {
      if (!this.wanting) return;
      this.set({ notice: e.message });
      this.searchTimer = setTimeout(() => this.wanting && this.find(), 5000);
      return;
    }
    if (!this.wanting || this.disposed) return;
    this.send({
      type,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      country: this.search.country,
      interests: this.search.interests.join(','),
    });
  }

  searchSoon() {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.wanting && this.find(), 1800);
  }

  async loadIce() {
    if (this.ice && Date.now() - this.iceAt < 2 * 3600_000) return;
    this.ice = await api('GET', '/api/ice');
    this.iceAt = Date.now();
  }

  receive(m) {
    switch (m.type) {
      case 'waiting':
      case 'pong':
        this.set({ online: m.online });
        break;
      case 'matched':
        if (this.wanting) this.meet(m);
        else this.send({ type: 'leave' });
        break;
      case 'signal':
        if (m.matchId === this.state.peer?.matchId) this.signal(m.data);
        break;
      case 'chat':
        this.set({ peerTyping: false });
        this.addMessage({ id: m.id || crypto.randomUUID(), from: 'them', text: m.text });
        this.markSeen();
        break;
      case 'delivered':
        this.updateMine((x) => (x.id === m.id && x.status === 'sent' ? 'delivered' : x.status));
        break;
      case 'seen': {
        // Seeing one message means the earlier ones were seen too.
        const upTo = this.state.messages.findIndex((x) => x.id === m.id);
        this.updateMine((x, i) => (i <= upTo ? 'seen' : x.status));
        break;
      }
      case 'typing':
        this.set({ peerTyping: true });
        clearTimeout(this.typingTimer);
        this.typingTimer = setTimeout(() => this.set({ peerTyping: false }), 3500);
        break;
      case 'peerLeft':
        this.endPeer();
        this.set({ phase: this.wanting ? 'left' : 'idle', peer: null });
        if (this.wanting) this.searchSoon();
        break;
      case 'slowDown':
        this.set({ notice: "You're skipping very fast. Slowing down for a moment." });
        clearTimeout(this.searchTimer);
        this.searchTimer = setTimeout(() => this.wanting && this.find(), 8000);
        break;
      case 'closed':
        this.wanting = false;
        this.endPeer();
        this.set({ phase: 'closed', closedReason: m.reason, peer: null });
        break;
      default:
    }
  }

  // --- the direct video call -----------------------------------------------

  meet(m) {
    this.endPeer();
    const pc = new RTCPeerConnection({
      iceServers: this.ice.iceServers,
      iceTransportPolicy: this.ice.relayOnly ? 'relay' : 'all',
    });
    this.pc = pc;
    this.early = [];
    this.work = Promise.resolve();
    const { matchId } = m;
    const remote = new MediaStream();
    this.set({ phase: 'connecting', peer: m, remote, messages: [], notice: '' });

    for (const track of this.stream.getTracks()) {
      const sender = pc.addTrack(track, this.stream);
      if (track.kind === 'video') this.videoSender = sender;
    }
    pc.ontrack = (e) => {
      if (!remote.getTracks().includes(e.track)) remote.addTrack(e.track);
    };
    pc.onicecandidate = (e) => {
      if (e.candidate) this.send({ type: 'signal', matchId, data: { candidate: e.candidate.toJSON() } });
    };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      if (pc.connectionState === 'connected') {
        clearTimeout(this.connectTimer);
        this.limitBitrate();
        this.set({ phase: 'live', notice: '' });
      } else if (pc.connectionState === 'failed') {
        this.giveUp();
      } else if (pc.connectionState === 'disconnected' && this.state.phase === 'live') {
        this.set({ notice: 'The connection is weak. Hang on…' });
      }
    };
    this.connectTimer = setTimeout(() => this.pc === pc && this.giveUp(), CONNECT_LIMIT_MS);

    if (m.caller) {
      this.queue(async () => {
        await pc.setLocalDescription(await pc.createOffer());
        this.send({ type: 'signal', matchId, data: { description: pc.localDescription.toJSON() } });
      });
    }
  }

  signal(data) {
    const { pc } = this;
    const { matchId } = this.state.peer;
    this.queue(async () => {
      if (data.description) {
        await pc.setRemoteDescription(data.description);
        for (const c of this.early.splice(0)) await pc.addIceCandidate(c);
        if (data.description.type === 'offer') {
          await pc.setLocalDescription(await pc.createAnswer());
          this.send({ type: 'signal', matchId, data: { description: pc.localDescription.toJSON() } });
        }
      } else if (data.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
        else this.early.push(data.candidate);
      }
    });
  }

  /** Runs call set-up steps one after another, and drops them if we have moved on to someone else. */
  queue(step) {
    const { pc } = this;
    this.work = this.work.then(async () => {
      if (this.pc !== pc) return;
      try {
        await step();
      } catch (e) {
        if (this.pc === pc) console.warn('Call set-up step failed', e);
      }
    });
  }

  giveUp() {
    this.endPeer();
    this.set({ phase: 'left', peer: null, notice: "The video couldn't connect. Finding someone else." });
    this.send({ type: 'leave' });
    this.searchSoon();
  }

  async limitBitrate() {
    try {
      const p = this.videoSender.getParameters();
      if (!p.encodings?.length) return;
      p.encodings[0].maxBitrate = MAX_VIDEO_BITRATE;
      await this.videoSender.setParameters(p);
    } catch {
      /* some browsers don't allow this, and the call works without it */
    }
  }

  endPeer() {
    clearTimeout(this.connectTimer);
    clearTimeout(this.searchTimer);
    if (this.pc) {
      const { pc } = this;
      this.pc = null;
      this.videoSender = null;
      pc.ontrack = pc.onicecandidate = pc.onconnectionstatechange = null;
      pc.close();
    }
    clearTimeout(this.typingTimer);
    if (this.state.remote || this.state.peerTyping) this.set({ remote: null, peerTyping: false });
  }

  addMessage(message) {
    this.set({ messages: [...this.state.messages, { ...message, at: Date.now() }].slice(-100) });
  }

  updateMine(statusOf) {
    this.set({ messages: this.state.messages.map((x, i) => (x.from === 'me' ? { ...x, status: statusOf(x, i) } : x)) });
  }
}
