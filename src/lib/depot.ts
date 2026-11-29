// Ce que la fenêtre de choix de fichier laisse sélectionner pour un audio.
// Les types exacts du m4a (audio/mp4, audio/x-m4a) sont nécessaires : sur Mac,
// certains navigateurs grisent les .m4a avec seulement « audio/* ».
export const ACCEPT_AUDIO = "audio/*,audio/mp4,audio/x-m4a,audio/m4a,audio/aac,audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/webm,video/mp4,.m4a,.mp3,.wav,.aac,.mp4,.ogg,.webm";

// Ce que la bibliothèque accepte en dépôt : un audio, une vidéo ou un PDF.
export const ACCEPT_RESSOURCE = `${ACCEPT_AUDIO},application/pdf,.pdf`;
