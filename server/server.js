const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const rooms = new Map();
const typingUsers = new Map(); // room -> Set of usernames typing

function generateRoomCode() {
  let code;
  do {
    code = Math.random().toString(36).substr(2, 5).toUpperCase();
  } while (rooms.has(code));
  return code;
}

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('create-room', ({ username }, callback) => {
    if (!username?.trim()) {
      callback({ error: 'Username required' });
      return;
    }
    const code = generateRoomCode();
    rooms.set(code, {
      users: [{ socketId: socket.id, name: username.trim() }],
      typing: new Set()
    });
    socket.join(code);
    console.log(`Room ${code} created by ${username}`);
    callback(code);
    const room = rooms.get(code);
    io.to(code).emit('user-list', room.users);
  });

  socket.on('join-room', ({ code, username }, callback) => {
    if (!rooms.has(code)) {
      callback({ error: 'Room not found' });
      return;
    }
    if (!username?.trim()) {
      callback({ error: 'Username required' });
      return;
    }
    const room = rooms.get(code);
    // Prevent duplicate names (simple check)
    if (room.users.some(u => u.name.toLowerCase() === username.toLowerCase())) {
      callback({ error: 'Username already taken in this room' });
      return;
    }
    room.users.push({ socketId: socket.id, name: username.trim() });
    socket.join(code);
    socket.to(code).emit('user-joined', username.trim());
    io.to(code).emit('user-list', room.users);
    callback({ success: true });
  });

  socket.on('leave-room', (code) => {
    if (rooms.has(code)) {
      const room = rooms.get(code);
      const leftUsername = room.users.find(u => u.socketId === socket.id)?.name || 'Someone';
      room.users = room.users.filter(u => u.socketId !== socket.id);
      socket.to(code).emit('user-left', leftUsername);
      io.to(code).emit('user-list', room.users);
      if (room.users.length === 0) {
        rooms.delete(code);
      }
    }
  });

  socket.on('send-message', ({ code, message, username, time }) => {
    io.to(code).emit('receive-message', {
      message,
      username: username.trim(),
      time
    });
  });

  socket.on('start-typing', ({ code, username }) => {
    if (!rooms.has(code)) return;
    const room = rooms.get(code);
    room.typing.add(username.trim());
    socket.to(code).emit('typing', Array.from(room.typing));
  });

  socket.on('stop-typing', ({ code, username }) => {
    if (!rooms.has(code)) return;
    const room = rooms.get(code);
    room.typing.delete(username.trim());
    if (room.typing.size === 0) {
      socket.to(code).emit('stop-typing-all');
    } else {
      socket.to(code).emit('typing', Array.from(room.typing));
    }
  });

  socket.on('disconnect', () => {
    for (let [code, room] of rooms) {
      const userIndex = room.users.findIndex(u => u.socketId === socket.id);
      if (userIndex !== -1) {
        const leftUsername = room.users[userIndex].name;
        room.users.splice(userIndex, 1);
        socket.to(code).emit('user-left', leftUsername);
        if (room.users.length === 0) {
          rooms.delete(code);
        } else {
          io.to(code).emit('user-list', room.users);
        }
      }
    }
    console.log('User disconnected:', socket.id);
  });
});

// Serve static files
app.use(express.static(path.join(__dirname, 'Client')));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'Client', 'index.html'));
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});

