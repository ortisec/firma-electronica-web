class DomainError(Exception):
    """Error de negocio con un mensaje apto para el cliente."""


class InvalidPdfError(DomainError):
    pass


class FileTooLargeError(DomainError):
    pass


class UnsupportedFileTypeError(DomainError):
    pass


class InvalidImageError(DomainError):
    pass


class InvalidPlacementError(DomainError):
    pass


class SigningError(DomainError):
    pass


class InvalidSigningRequestError(DomainError):
    pass


class AntivirusUnavailableError(DomainError):
    pass


class InfectedFileError(DomainError):
    pass
