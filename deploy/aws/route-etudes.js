// CloudFront Function, viewer-request association. Keep other website paths intact.
function handler(event) {
  var request = event.request;
  if (request.uri === '/carnatic/etudes' || request.uri === '/carnatic/etudes/') {
    request.uri = '/carnatic/etudes/index.html';
  }
  return request;
}
