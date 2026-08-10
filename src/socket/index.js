const jwt = require('jsonwebtoken');
const { allowedOrigins } = require('../config/cors');

let io = null;

const initSocket = (httpServer) => {
  const { Server } = require('socket.io');

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) return next(new Error('Token manquant.'));

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      socket.user = decoded;
      next();
    } catch (err) {
      next(new Error('Token invalide ou expiré.'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);

    if (socket.user.roles?.includes('ADMIN')) socket.join('admins');
    if (socket.user.roles?.includes('MEDECIN')) socket.join('medecins');
    if (socket.user.roles?.includes('AGENT_PROXIMITE')) socket.join('agents');

    socket.on('join:request', async (requestId) => {
      try {
        const MedicalRequest = require('../models/MedicalRequest');
        const Assignment = require('../models/Assignment');
        const request = await MedicalRequest.findByPk(requestId);
        if (!request) return;

        const userId = socket.user.id;
        const roles = socket.user.roles || [];
        const isAdmin = roles.includes('ADMIN');
        const isCreator = request.created_by === userId;
        const isMedecin = roles.includes('MEDECIN') && request.medecin_id === userId;

        let isAssignedAgent = false;
        if (roles.includes('AGENT_PROXIMITE')) {
          const assignment = await Assignment.findOne({ where: { request_id: requestId, agent_id: userId } });
          isAssignedAgent = !!assignment;
        }

        if (isAdmin || isCreator || isMedecin || isAssignedAgent) {
          socket.join(`request:${requestId}`);
        }
      } catch (err) {
        // Silently reject unauthorized room joins
      }
    });

    socket.on('leave:request', (requestId) => {
      socket.leave(`request:${requestId}`);
    });

    socket.on('disconnect', () => {
      // Disconnected
    });
  });

  return io;
};

const getIO = () => {
  if (!io) throw new Error('Socket.IO non initialisé.');
  return io;
};

module.exports = { initSocket, getIO };
