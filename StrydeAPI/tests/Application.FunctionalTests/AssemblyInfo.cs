using NUnit.Framework;

// Functional tests share a real PostgreSQL database — run sequentially
// to prevent connection drops and state corruption between tests.
[assembly: Parallelizable(ParallelScope.None)]
[assembly: LevelOfParallelism(1)]
