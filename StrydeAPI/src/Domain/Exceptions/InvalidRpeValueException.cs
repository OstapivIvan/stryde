namespace Stryde.Domain.Exceptions;

public class InvalidRpeValueException : Exception
{
    public InvalidRpeValueException(int rpe)
        : base($"RPE value '{rpe}' is invalid. Must be between 1 and 10.") { }
}
